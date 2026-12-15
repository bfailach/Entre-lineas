/**
 * Makes an existing account an admin, or takes admin away.
 *   npm run admin:grant -- you@example.com
 *   npm run admin:grant -- you@example.com --revoke
 */
import postgres from "postgres";

const [email, flag] = process.argv.slice(2);
if (!email || (flag && flag !== "--revoke")) {
  console.error("Usage: npm run admin:grant -- <email> [--revoke]");
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
const revoke = flag === "--revoke";
const rows = revoke
  ? await sql`UPDATE users SET role = CASE WHEN EXISTS (SELECT 1 FROM seller_members WHERE user_id = users.id) THEN 'seller'::user_role ELSE 'customer'::user_role END
      WHERE email = ${email} AND role = 'admin' RETURNING id`
  : await sql`UPDATE users SET role = 'admin' WHERE email = ${email} RETURNING id`;
if (rows.length === 0) {
  console.error(revoke ? `${email} is not an admin` : `No account with email ${email}`);
  await sql.end();
  process.exit(1);
}
await sql`INSERT INTO audit_log (actor_role, action, subject_type, subject_id) VALUES ('system', ${revoke ? "admin.revoke" : "admin.grant"}, 'user', ${rows[0]!.id})`;
console.log(revoke ? `${email} is no longer an admin` : `${email} is now an admin. Open /admin.`);
await sql.end();
