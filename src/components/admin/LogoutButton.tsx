import { Button } from "@/components/ui/Button";
import { logoutAction } from "@/components/admin/logout";

/**
 * The way out of the panel (T3): one large, plain button that clears the session.
 * A plain form means it works even before JavaScript finishes loading.
 */
export function LogoutButton() {
  return (
    <form action={logoutAction} className="ml-auto">
      <Button type="submit" variant="secondary" size="md">
        Salir
      </Button>
    </form>
  );
}
