import type { ReactNode } from "react";
import { ClusterProvider } from "@/components/cluster/provider";
import { ContentProvider } from "@/components/content-provider";
import { SearchProvider } from "@/components/search/search";
import { withoutBodies } from "@/lib/content/public";
import { content, release } from "@/lib/content/build";
import { Footer } from "./footer";
import { Header } from "./header";
import styles from "./shell.module.css";
import { ViewCounter } from "./view-counter";

/** Header, footer and live content around every public page. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <ContentProvider initial={withoutBodies(content)}>
      <ClusterProvider>
        <SearchProvider>
          <a href="#main" className="skip">
            Skip to content
          </a>
          <Header />
          <main id="main" className={styles.main} tabIndex={-1}>
            {children}
          </main>
          <Footer release={release} />
          <ViewCounter />
        </SearchProvider>
      </ClusterProvider>
    </ContentProvider>
  );
}
