import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: "Datos de la tienda",
  robots: { index: false, follow: false },
};

/**
 * Los datos de la tienda (S1, T8): un solo lugar para cambiar el nombre, el
 * WhatsApp y los textos que se ven en la tienda. Arranca con lo que la tienda
 * muestra hoy, ya sea lo guardado o el texto original.
 */
export default async function AjustesPage() {
  const settings = await getSettings();

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl">Los datos de tu tienda</h1>
        <p className="text-sm text-ink-soft">
          Acá cambiás el nombre, el WhatsApp y los textos que ven tus clientas. Escribí lo que
          quieras y tocá “Guardar cambios”.
        </p>
      </header>

      <SettingsForm settings={settings} />
    </div>
  );
}
