import { getMessages } from "@/lib/data";
import { MessagesList } from "@/components/admin/messages-list";

export const dynamic = "force-dynamic";

export default async function AdminMessagesPage() {
  const messages = await getMessages();
  return (
    <div className="mx-auto max-w-3xl">
      <MessagesList messages={messages} />
    </div>
  );
}
