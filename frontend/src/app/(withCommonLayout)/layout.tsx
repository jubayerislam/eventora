import ChatBot from "@/components/Common/ChatBot";
import Footer from "@/components/Common/Footer";
import Header from "@/components/Common/Header";
import React from "react";
import { getPublicSiteSettings } from "@/lib/siteSettings";

const CommonLayout = async ({ children }: { children: React.ReactNode }) => {
  // C2: white-label brand / contact details (cached; falls back to the built-in brand)
  const settings = await getPublicSiteSettings();
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <Header settings={settings} />
      <main id="main-content" className="flex-1 pt-[72px] md:pt-[94px]">
        {children}
      </main>
      <ChatBot />
      <Footer settings={settings} />
    </div>
  );
};

export default CommonLayout;
