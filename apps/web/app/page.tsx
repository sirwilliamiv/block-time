import { Archivo, Silkscreen } from "next/font/google";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { checkOnboardingRedirect } from "@calcom/features/auth/lib/onboardingUtils";
import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import prisma from "@calcom/prisma";

import { buildLegacyRequest } from "@lib/buildLegacyCtx";

import BlockTimeLanding from "~/landing/BlockTimeLanding";

async function getBookingConfig() {
  const eventType = await prisma.eventType.findFirst({
    where: { hidden: false, owner: { username: { not: null } } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      slug: true,
      length: true,
      title: true,
      owner: { select: { username: true, name: true } },
    },
  });
  if (!eventType?.owner?.username) return null;
  return {
    eventTypeId: eventType.id,
    eventTypeSlug: eventType.slug,
    username: eventType.owner.username,
    length: eventType.length,
    title: eventType.title,
    hostName: eventType.owner.name ?? eventType.owner.username,
  };
}

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
  display: "swap",
});
const silkscreen = Silkscreen({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

const RedirectPage = async () => {
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });

  if (!session?.user?.id) {
    const booking = await getBookingConfig();
    return (
      <BlockTimeLanding
        uiFontClass={archivo.className}
        pixelFontClass={silkscreen.className}
        booking={booking}
      />
    );
  }

  // Check if user needs onboarding and redirect before going to event-types
  const organizationId = session.user.profile?.organizationId ?? null;
  const onboardingPath = await checkOnboardingRedirect(session.user.id, {
    checkEmailVerification: true,
    organizationId,
  });
  if (onboardingPath) {
    redirect(onboardingPath);
  }

  redirect("/event-types");
};

export default RedirectPage;
