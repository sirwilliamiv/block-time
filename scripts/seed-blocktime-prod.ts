/**
 * Production seed for the Block Time instance. Reads all credentials from
 * env so nothing sensitive is hard-coded:
 *   BT_ADMIN_EMAIL, BT_ADMIN_USERNAME, BT_ADMIN_NAME, BT_ADMIN_PASSWORD, BT_ADMIN_TZ
 * Run: (with DATABASE_URL + DATABASE_DIRECT_URL + BT_* set)
 *   npx ts-node --transpile-only scripts/seed-blocktime-prod.ts
 */
import prisma from "@calcom/prisma";

import { createUserAndEventType } from "./seed-utils";

async function main() {
  const email = process.env.BT_ADMIN_EMAIL;
  const username = process.env.BT_ADMIN_USERNAME;
  const password = process.env.BT_ADMIN_PASSWORD;
  if (!email || !username || !password) {
    throw new Error("BT_ADMIN_EMAIL, BT_ADMIN_USERNAME, BT_ADMIN_PASSWORD are required");
  }
  await createUserAndEventType({
    user: {
      email,
      username,
      password,
      name: process.env.BT_ADMIN_NAME || "Billy",
      timeZone: process.env.BT_ADMIN_TZ || "America/New_York",
      completedOnboarding: true,
      role: "ADMIN",
    },
    eventTypes: [
      { title: "Meeting", slug: "meeting", length: 30, description: "A 30-minute block." },
      { title: "Deep Work", slug: "deep-work", length: 60, description: "An hour-long block." },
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
