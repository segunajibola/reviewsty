"use client";

import { ActionButton } from "@/components/app/action-button";
import { acceptInvite } from "@/app/actions/business";

export function AcceptInvite({ token }: { token: string }) {
  return <ActionButton action={() => acceptInvite(token)}>Accept invitation</ActionButton>;
}
