import { UrlForm } from "@/components/UrlForm";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col items-center px-5 py-16 sm:py-24">
      <h1 className="mb-8 text-sm font-semibold tracking-wide text-zinc-400">VibeCard</h1>
      <UrlForm />
    </main>
  );
}
