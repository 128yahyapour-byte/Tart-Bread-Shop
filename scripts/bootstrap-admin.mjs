import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

function loadEnvFile(filePath) {
  let contents;
  try {
    contents = readFileSync(filePath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }

  for (const line of contents.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;

    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

async function main() {
  const envFile = process.env.TART_BREAD_ENV_FILE || ".env.local";
  loadEnvFile(envFile);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey || supabaseUrl.includes("YOUR-PROJECT") || serviceRoleKey.includes("…")) {
    throw new Error(`متغیرهای معتبر Supabase در ${envFile} پیدا نشدند.`);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: existingAdmins, error: lookupError } = await supabase
    .from("admin_users")
    .select("id")
    .limit(1);
  if (lookupError) throw new Error(`بررسی مدیران موجود ناموفق بود: ${lookupError.message}`);
  if (existingAdmins?.length) throw new Error("حداقل یک حساب مدیر وجود دارد؛ این اسکریپت فقط برای راه‌اندازی نخستین حساب است.");

  const prompt = createInterface({ input: stdin, output: stdout });
  let email;
  let fullName;
  try {
    email = (await prompt.question("ایمیل مدیر ارشد: ")).trim().toLowerCase();
    fullName = (await prompt.question("نام مدیر ارشد: ")).trim();
  } finally {
    prompt.close();
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("نشانی ایمیل معتبر وارد کنید.");
  if (fullName.length < 2) throw new Error("نام مدیر باید دست‌کم دو نویسه باشد.");

  const password = randomBytes(24).toString("base64url");
  const passwordHash = await bcrypt.hash(password, 12);
  const { error: insertError } = await supabase.from("admin_users").insert({
    email,
    password_hash: passwordHash,
    full_name: fullName,
    role: "super_admin",
    is_active: true,
    must_change_password: true
  });
  if (insertError) throw new Error(`ساخت حساب مدیر ناموفق بود: ${insertError.message}`);

  console.log("\nحساب مدیر ارشد ساخته شد. رمز موقت را اکنون در محل امن نگه دارید؛ دوباره نمایش داده نمی‌شود:");
  console.log(password);
  console.log("در نخستین ورود، رمز جدید تعیین کنید.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "ساخت حساب مدیر ناموفق بود.");
  process.exitCode = 1;
});
