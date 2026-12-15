/**
 * Adds an existing account to a shop's team (until seller sign-up ships).
 *   npm run seller:grant -- reader@example.com libreria-la-lengua [owner|manager|staff]
 */
import postgres from "postgres";

const [email, slug, role = "owner"] = process.argv.slice(2);
if (!email || !slug || !["owner", "manager", "staff"].includes(role)) {
  console.error("Usage: npm run seller:grant -- <email> <seller-slug> [owner|manager|staff]");
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
const [user] = await sql`SELECT id FROM users WHERE email = ${email}`;
const [seller] = await sql`SELECT id, display_name FROM sellers WHERE slug = ${slug}`;
if (!user || !seller) {
  console.error(!user ? `No account with email ${email}` : `No seller with slug ${slug}`);
  await sql.end();
  process.exit(1);
}
await sql`INSERT INTO seller_members (seller_id, user_id, role) VALUES (${seller.id}, ${user.id}, ${role})
  ON CONFLICT (seller_id, user_id) DO UPDATE SET role = EXCLUDED.role`;
await sql`UPDATE users SET role = 'seller' WHERE id = ${user.id} AND role = 'customer'`;
console.log(`${email} is now ${role} of ${seller.display_name}`);
await sql.end();
