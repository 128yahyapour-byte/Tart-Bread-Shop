import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import BlogPostEditor from "@/components/admin/BlogPostEditor";

export const metadata = { title: "نوشتهٔ تازه | پنل مدیریت نان تارت" };
export default async function NewBlogPostPage() {
  await requireAdmin("admin");
  return <div className="space-y-5"><Link href="/admin/blog" className="text-sm font-bold text-tart-red-dark">بازگشت به مجله</Link><h1 className="text-2xl font-extrabold">نوشتهٔ تازه</h1><BlogPostEditor /></div>;
}
