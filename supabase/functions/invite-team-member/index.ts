import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const appUrl = Deno.env.get("APP_URL");
  if (!token || !supabaseUrl || !anonKey || !serviceRoleKey || !appUrl) {
    return jsonResponse(401, { error: "Authentication or function configuration is missing." });
  }

  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await caller.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) return jsonResponse(401, { error: "Valid authentication is required." });

  let input: Record<string, unknown>;
  try {
    input = await request.json();
  } catch {
    return jsonResponse(400, { error: "Request body must be valid JSON." });
  }
  const businessId = typeof input.business_id === "string" ? input.business_id.trim() : "";
  const action = typeof input.action === "string" ? input.action : "";
  if (!businessId) return jsonResponse(400, { error: "business_id is required." });

  const { data: owner, error: ownerError } = await caller
    .from("team_members")
    .select("id")
    .eq("business_id", businessId)
    .eq("user_id", user.id)
    .eq("role", "owner")
    .eq("active", true)
    .maybeSingle();
  if (ownerError || !owner) return jsonResponse(403, { error: "Only an active business owner can manage team members." });

  if (action === "invite") {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const phone = typeof input.phone === "string" ? input.phone.trim() : null;
    const role = typeof input.role === "string" ? input.role : "";
    if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return jsonResponse(400, { error: "A valid name and email are required." });
    }
    if (!["manager", "cashier", "seller"].includes(role)) {
      return jsonResponse(400, { error: "Role must be manager, cashier, or seller." });
    }
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${appUrl.replace(/\/$/, "")}/index.html`,
      data: { full_name: name, phone: phone },
    });
    const invitedUser = invited.user;
    if (inviteError || !invitedUser) {
      return jsonResponse(400, { error: inviteError?.message || "Invitation could not be sent." });
    }

    const { data: member, error: insertError } = await caller
      .from("team_members")
      .insert({
        business_id: businessId,
        user_id: invitedUser.id,
        email,
        name,
        phone,
        role,
        active: true,
        created_by: user.id,
      })
      .select("id,business_id,user_id,email,name,phone,role,active")
      .single();
    if (insertError || !member) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(invitedUser.id);
      if (cleanupError) console.error("Invite rollback failed:", cleanupError.message);
      return jsonResponse(400, { error: insertError?.message || "Team membership could not be created." });
    }
    return jsonResponse(200, { member });
  }

  const memberId = typeof input.member_id === "string" ? input.member_id.trim() : "";
  if (!memberId) return jsonResponse(400, { error: "member_id is required." });
  const { data: target, error: targetError } = await caller
    .from("team_members")
    .select("id,user_id,role")
    .eq("id", memberId)
    .eq("business_id", businessId)
    .maybeSingle();
  if (targetError || !target) return jsonResponse(404, { error: "Team member not found." });
  if (target.role === "owner" || target.user_id === user.id) {
    return jsonResponse(400, { error: "The owner account cannot be modified through team management." });
  }

  if (action === "update") {
    const update: Record<string, unknown> = {};
    if (Object.hasOwn(input, "role")) {
      if (!["manager", "cashier", "seller"].includes(String(input.role))) {
        return jsonResponse(400, { error: "Role must be manager, cashier, or seller." });
      }
      update.role = input.role;
    }
    if (Object.hasOwn(input, "active")) {
      if (typeof input.active !== "boolean") return jsonResponse(400, { error: "active must be a boolean." });
      update.active = input.active;
    }
    if (!Object.keys(update).length) return jsonResponse(400, { error: "No member fields were provided." });
    const { data: member, error: updateError } = await caller
      .from("team_members")
      .update(update)
      .eq("id", memberId)
      .eq("business_id", businessId)
      .select("id,business_id,user_id,email,name,phone,role,active")
      .single();
    if (updateError || !member) return jsonResponse(400, { error: updateError?.message || "Member update failed." });
    return jsonResponse(200, { member });
  }

  if (action === "remove") {
    const { error: removeError } = await caller
      .from("team_members")
      .delete()
      .eq("id", memberId)
      .eq("business_id", businessId);
    if (removeError) return jsonResponse(400, { error: removeError.message });
    return jsonResponse(200, { removed: true });
  }

  return jsonResponse(400, { error: "Unsupported team action." });
});
