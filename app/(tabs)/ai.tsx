import { useLocalSearchParams } from "expo-router";

import { AskAIChat, type AskAIParams } from "../../components/ai/ask-ai-chat";

export default function AskAIScreen() {
  const params = useLocalSearchParams<AskAIParams>();
  return <AskAIChat params={params} />;
}
