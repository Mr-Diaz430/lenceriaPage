import { site } from "@/config/site";

export default function HomePage() {
  return (
    <main className="p-8">
      <h1 className="text-3xl">{site.name}</h1>
    </main>
  );
}
