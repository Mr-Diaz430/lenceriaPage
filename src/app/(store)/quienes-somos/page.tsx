import { Container } from "@/components/ui/Container";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Quiénes somos" };

export default async function AboutPage() {
  const settings = await getSettings();

  return (
    <Container className="max-w-2xl py-12">
      <article className="space-y-5">
        <p className="eyebrow">La tienda</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">Quiénes somos</h1>
        {settings.aboutText.split(/\n{2,}/).map((paragraph) => (
          <p key={paragraph} className="text-ink-soft">
            {paragraph}
          </p>
        ))}
      </article>
    </Container>
  );
}
