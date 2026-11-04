import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type FamilyResult =
  | { familyId: string; error: null }
  | { familyId: null; error: string };

/**
 * Returns the family the signed-in parent should see, creating one on first use.
 *
 * A parent can belong to more than one family (for example after being added to a
 * co-parent's family). In that case we use the family they joined most recently, so
 * joining a co-parent's family takes them there. The database function
 * add_family_member_by_email uses the same rule.
 */
export async function getOrCreateFamilyId(user: User): Promise<FamilyResult> {
  const { data: memberships, error: membershipError } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .order("joined_at", { ascending: false })
    .limit(1);

  if (membershipError) {
    return { familyId: null, error: `Failed to load your family: ${membershipError.message}` };
  }

  const existingFamilyId = memberships?.[0]?.family_id;
  if (existingFamilyId) {
    return { familyId: existingFamilyId, error: null };
  }

  const name = user.user_metadata?.full_name || user.email?.split("@")[0] || "Your";
  const { data: newFamilyId, error: createError } = await supabase.rpc(
    "create_family_for_current_user",
    { family_name: `${name}'s Family` },
  );

  if (createError || !newFamilyId) {
    return {
      familyId: null,
      error: `Failed to set up your family: ${createError?.message ?? "no family was created"}`,
    };
  }

  return { familyId: newFamilyId, error: null };
}
