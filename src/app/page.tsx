import Link from "next/link";
import StudentPortalClient from "./StudentPortalClient";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF]">
      <header className="bg-[#F6F4EF]/90 backdrop-blur-xs border-b border-[#E4DFD6] sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="font-serif text-2xl font-semibold tracking-tight text-[#161614] flex items-baseline gap-0.5"
          >
            <span>ExamDesk</span>
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#143D30]" />
          </Link>
          <Link
            href="/admin"
            className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5E5B55] hover:text-[#143D30] transition-colors"
          >
            Instructor Login →
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <StudentPortalClient />
      </main>
    </div>
  );
}
