/**
 * Seeds the Block Time demo instance: one admin user with a bookable
 * 30-minute event type that the landing-page booking board points at.
 *
 * Run: yarn ts-node --transpile-only scripts/seed-blocktime.ts
 */
import prisma from "@calcom/prisma";

import { createUserAndEventType } from "./seed-utils";

async function main() {
  await createUserAndEventType({
    user: {
      email: "billy@blocktime.local",
      password: "BlockTime.Local.2026",
      username: "billy",
      name: "Billy",
      completedOnboarding: true,
      role: "ADMIN",
    },
    eventTypes: [
      {
        title: "Meeting",
        slug: "meeting",
        length: 30,
        description: "A 30-minute block.",
      },
    ],
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
