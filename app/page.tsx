import { getPinUser } from "./pin-auth";
import { PinLogin } from "./pin-login";
import { VocabApp } from "./vocab-app";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getPinUser();
  if (!user) return <PinLogin />;

  return (
    <VocabApp
      user={{
        displayName: user.username,
        username: user.username,
      }}
    />
  );
}
