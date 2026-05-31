import { supabase } from "./supabase";

export async function getFamilyId(): Promise<string | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", u.user.id)
    .maybeSingle();
  return data?.family_id ?? null;
}
