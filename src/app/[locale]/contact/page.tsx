import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import SectionHeading from "@/components/ui/SectionHeading";
import Card from "@/components/ui/Card";
import ContactForm from "@/components/ContactForm";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Contact Us — Forever (לעולם)" };
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  // The contact form's strings live in the "About" namespace, where the form started.
  const t = await getTranslations("About");

  return (
    <section className="px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <SectionHeading title={t("contactTitle")} subtitle={t("contactSubtitle")} as="h1" />
        <Card className="mt-8">
          <ContactForm />
        </Card>
      </div>
    </section>
  );
}
