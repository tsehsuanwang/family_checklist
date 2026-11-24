"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { getOrCreateFamilyId } from "@/lib/family";
import {
  SPECIAL_DAY_COLUMNS,
  WEEKDAY_NAMES,
  describeSpecialDay,
  getDateDaysAgo,
  getToday,
  type SpecialDay,
} from "@/lib/schedule";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

const formatRange = (day: SpecialDay) =>
  day.starts_on === day.ends_on ? formatDate(day.starts_on) : `${formatDate(day.starts_on)} – ${formatDate(day.ends_on)}`;

interface Child {
  id: string;
  display_name: string;
  avatar_url: string | null;
  sort_order: number;
  is_active: boolean;
}

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [children, setChildren] = useState<Child[]>([]);
  const [newChildName, setNewChildName] = useState("");
  const [coParentEmail, setCoParentEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [specialDays, setSpecialDays] = useState<SpecialDay[]>([]);
  const [specialStart, setSpecialStart] = useState(getToday());
  const [specialEnd, setSpecialEnd] = useState("");
  const [specialSchedule, setSpecialSchedule] = useState("off");
  const [specialLabel, setSpecialLabel] = useState("");
  const [savingSpecialDay, setSavingSpecialDay] = useState(false);
  const [specialDayError, setSpecialDayError] = useState("");

  useEffect(() => {
    const checkAuthAndLoadChildren = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        router.push("/auth/login");
        return;
      }

      setUser(sessionData.session.user);

      // Load full name from user metadata
      const name = sessionData.session.user.user_metadata?.full_name || "";
      setFullName(name);

      const { familyId: currentFamilyId, error: familyError } = await getOrCreateFamilyId(
        sessionData.session.user,
      );

      if (familyError) {
        setError(familyError);
        setLoading(false);
        return;
      }

      setFamilyId(currentFamilyId);

      // Load children from Supabase
      const { data, error: childrenError } = await supabase
        .from("children")
        .select("*")
        .eq("family_id", currentFamilyId)
        .order("sort_order", { ascending: true });

      if (childrenError) {
        console.error("Error loading children:", childrenError);
        setError("Failed to load children");
      } else {
        setChildren(data || []);
      }

      const { data: specialDayData, error: specialDaysError } = await supabase
        .from("special_days")
        .select(SPECIAL_DAY_COLUMNS)
        .eq("family_id", currentFamilyId)
        .gte("ends_on", getDateDaysAgo(7))
        .order("starts_on", { ascending: true });

      if (specialDaysError) {
        setSpecialDayError(`Failed to load special days: ${specialDaysError.message}`);
      } else {
        setSpecialDays(specialDayData || []);
      }

      setLoading(false);
    };

    checkAuthAndLoadChildren();
  }, [router]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !fullName.trim()) return;

    setSavingName(true);
    setError("");

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        data: { full_name: fullName.trim() },
      });

      if (updateError) throw updateError;
      // Update local user state
      setUser({ ...user, user_metadata: { ...user.user_metadata, full_name: fullName.trim() } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save name");
    } finally {
      setSavingName(false);
    }
  };

  const handleAddChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChildName.trim() || !user) return;

    if (!familyId) {
      setError("Your family is still being set up. Refresh the page and try again.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const { data, error: insertError } = await supabase
        .from("children")
        .insert([
          {
            family_id: familyId,
            display_name: newChildName.trim(),
            sort_order: children.length,
            is_active: true,
          },
        ])
        .select();

      if (insertError) throw insertError;

      if (data) {
        setChildren([...children, data[0]]);
        setNewChildName("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add child");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCoParent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coParentEmail.trim()) return;

    setSubmitting(true);
    setError("");
    const { error: addError } = await supabase.rpc("add_family_member_by_email", {
      member_email: coParentEmail.trim(),
    });

    if (addError) {
      setError(addError.message);
    } else {
      setCoParentEmail("");
    }
    setSubmitting(false);
  };

  const handleDeleteChild = async (childId: string) => {
    if (!confirm("Are you sure?")) return;

    try {
      const { error: deleteError } = await supabase
        .from("children")
        .delete()
        .eq("id", childId);

      if (deleteError) throw deleteError;

      setChildren(children.filter((c) => c.id !== childId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete child");
    }
  };

  const handleAddSpecialDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!familyId || !specialStart) return;

    const endsOn = specialEnd || specialStart;
    if (endsOn < specialStart) {
      setSpecialDayError("The end date can't be before the start date.");
      return;
    }

    setSavingSpecialDay(true);
    setSpecialDayError("");

    const { data, error: insertError } = await supabase
      .from("special_days")
      .insert({
        family_id: familyId,
        starts_on: specialStart,
        ends_on: endsOn,
        acts_like_day: specialSchedule.startsWith("off") ? null : Number(specialSchedule),
        counts_as_complete: specialSchedule === "off_complete",
        label: specialLabel.trim() || null,
      })
      .select(SPECIAL_DAY_COLUMNS)
      .single();

    if (insertError) {
      setSpecialDayError(insertError.message);
    } else if (data) {
      setSpecialDays([...specialDays, data].sort((left, right) => left.starts_on.localeCompare(right.starts_on)));
      setSpecialEnd("");
      setSpecialLabel("");
    }
    setSavingSpecialDay(false);
  };

  const handleDeleteSpecialDay = async (day: SpecialDay) => {
    const name = day.label || describeSpecialDay(day);
    if (!confirm(`Remove "${name}" (${formatRange(day)})? Routines will go back to their usual schedule on those dates.`)) return;

    const { error: deleteError } = await supabase.from("special_days").delete().eq("id", day.id);
    if (deleteError) {
      setSpecialDayError(deleteError.message);
      return;
    }
    setSpecialDays(specialDays.filter((item) => item.id !== day.id));
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/auth/login");
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center text-slate-900">
        <p>Loading...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden px-5 py-6 text-slate-900 sm:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-2xl flex-col">
        <header className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-2.5">
            <span className="brand-mark" aria-hidden="true">✓</span>
            <span className="text-sm font-bold tracking-wide text-slate-700">Kusuma App</span>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => router.push("/routines")}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
            >
              Routines
            </button>
            <button
              onClick={() => router.push("/dashboard")}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
            >
              Dashboard
            </button>
            <button
              onClick={handleLogout}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
            >
              Logout
            </button>
          </div>
        </header>

        <section className="flex-1">
          <h1 className="text-3xl font-black text-slate-950 mb-2">Settings</h1>
          <p className="text-slate-600 mb-8">Manage your children and family settings.</p>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 mb-8">
            <h2 className="text-xl font-bold text-slate-950 mb-4">Your Name</h2>

            <form onSubmit={handleSaveName} className="mb-6 pb-6 border-b border-slate-200">
              <label htmlFor="fullName" className="block text-sm font-semibold mb-2 text-slate-700">
                Full Name
              </label>
              <div className="flex gap-2">
                <input
                  id="fullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="flex-1 px-4 py-2 border-2 border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="px-6 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingName ? "Saving..." : "Save"}
                </button>
              </div>
            </form>

            <form onSubmit={handleAddCoParent}>
              <label htmlFor="coParentEmail" className="block text-sm font-semibold mb-2 text-slate-700">
                Add another parent
              </label>
              <div className="flex gap-2">
                <input
                  id="coParentEmail"
                  type="email"
                  value={coParentEmail}
                  onChange={(e) => setCoParentEmail(e.target.value)}
                  placeholder="parent@email.com"
                  className="flex-1 px-4 py-2 border-2 border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={submitting || !coParentEmail.trim() || !familyId}
                  className="px-6 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? "Adding..." : "Add"}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">They must create their account first. Shared routines are assigned to child profiles.</p>
            </form>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 mb-8">
            <h2 className="text-xl font-bold text-slate-950 mb-6">Your Children</h2>

            {error && (
              <div className="p-3 mb-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleAddChild} className="mb-6 pb-6 border-b border-slate-200">
              <label htmlFor="childName" className="block text-sm font-semibold mb-2 text-slate-700">
                Add a new child
              </label>
              <div className="flex gap-2">
                <input
                  id="childName"
                  type="text"
                  value={newChildName}
                  onChange={(e) => setNewChildName(e.target.value)}
                  placeholder="Enter child's name"
                  className="flex-1 px-4 py-2 border-2 border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={submitting || !newChildName.trim() || !familyId}
                  className="px-6 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? "Adding..." : familyId ? "Add" : "Setting up..."}
                </button>
              </div>
            </form>

            {children.length === 0 ? (
              <p className="text-slate-500 text-sm">No children yet. Add one to get started!</p>
            ) : (
              <ul className="space-y-2">
                {children.map((child) => (
                  <li
                    key={child.id}
                    className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
                  >
                    <span className="font-medium text-slate-900">{child.display_name}</span>
                    <button
                      onClick={() => handleDeleteChild(child.id)}
                      className="text-xs text-red-600 hover:text-red-700 font-semibold"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 mb-8">
            <h2 className="text-xl font-bold text-slate-950 mb-1">Special Days</h2>
            <p className="text-sm text-slate-500 mb-6">
              Holidays, trips or sick days: give everyone the day off, or run a different day&apos;s routines.
              Choose &quot;counts as 100%&quot; to cancel the routines and still give full credit, even for a day that already passed.
            </p>

            {specialDayError && (
              <div className="p-3 mb-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {specialDayError}
              </div>
            )}

            <form onSubmit={handleAddSpecialDay} className="mb-6 pb-6 border-b border-slate-200 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="specialStart" className="block text-sm font-semibold mb-2 text-slate-700">
                    From
                  </label>
                  <input
                    id="specialStart"
                    type="date"
                    required
                    value={specialStart}
                    onChange={(e) => setSpecialStart(e.target.value)}
                    className="w-full px-4 py-2 border-2 border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="specialEnd" className="block text-sm font-semibold mb-2 text-slate-700">
                    To <span className="font-normal text-slate-400">(optional, for more than one day)</span>
                  </label>
                  <input
                    id="specialEnd"
                    type="date"
                    min={specialStart}
                    value={specialEnd}
                    onChange={(e) => setSpecialEnd(e.target.value)}
                    className="w-full px-4 py-2 border-2 border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="specialSchedule" className="block text-sm font-semibold mb-2 text-slate-700">
                    Schedule
                  </label>
                  <select
                    id="specialSchedule"
                    value={specialSchedule}
                    onChange={(e) => setSpecialSchedule(e.target.value)}
                    className="w-full px-4 py-2 border-2 border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="off">Day off: no routines</option>
                    <option value="off_complete">Day off: no routines, counts as 100%</option>
                    <option value="6">Like a Saturday</option>
                    <option value="0">Like a Sunday</option>
                    {[1, 2, 3, 4, 5].map((day) => (
                      <option key={day} value={day}>Like a {WEEKDAY_NAMES[day]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="specialLabel" className="block text-sm font-semibold mb-2 text-slate-700">
                    Name <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="specialLabel"
                    type="text"
                    maxLength={80}
                    value={specialLabel}
                    onChange={(e) => setSpecialLabel(e.target.value)}
                    placeholder="e.g. Thanksgiving"
                    className="w-full px-4 py-2 border-2 border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingSpecialDay || !familyId || !specialStart}
                className="px-6 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {savingSpecialDay ? "Adding..." : "Add special day"}
              </button>
            </form>

            {specialDays.length === 0 ? (
              <p className="text-slate-500 text-sm">No special days coming up or in the past week.</p>
            ) : (
              <ul className="space-y-2">
                {specialDays.map((day) => (
                  <li key={day.id} className="flex items-center justify-between gap-3 p-3 bg-slate-50 rounded-lg">
                    <div>
                      <p className="font-medium text-slate-900">
                        {day.label || describeSpecialDay(day)}
                        {day.label && <span className="ml-2 text-xs font-semibold text-violet-700">{describeSpecialDay(day)}</span>}
                      </p>
                      <p className="text-xs text-slate-500">{formatRange(day)}</p>
                    </div>
                    <button
                      onClick={() => handleDeleteSpecialDay(day)}
                      className="text-xs text-red-600 hover:text-red-700 font-semibold"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="text-sm text-slate-500">
            <p>Logged in as: <strong>{user?.email}</strong></p>
          </div>
        </section>

        <footer className="pb-2 text-center text-xs font-medium text-slate-400">
          One small step at a time.
        </footer>
      </div>
    </main>
  );
}
