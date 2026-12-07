import { InvitePage } from "./InvitePage";

export default async function AssistantInvitation({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <InvitePage token={typeof token === "string" ? token : ""} />;
}
