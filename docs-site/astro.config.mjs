import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://jumace.github.io",
  base: "/repocrumbs",
  image: {
    service: {
      entrypoint: "astro/assets/services/noop",
    },
  },
  integrations: [
    react(),
    starlight({
      title: "RepoCrumbs",
      description:
        "Collect repository history once, explore it locally, and understand what the data can—and cannot—tell you.",
      sidebar: [
        {
          label: "Start here",
          items: [
            { label: "Overview", link: "/" },
            { label: "Get started", link: "/get-started/" },
          ],
        },
        {
          label: "Understand RepoCrumbs",
          items: [
            { label: "Project background", link: "/project-background/" },
            { label: "Architecture", link: "/architecture/" },
            { label: "Glossary", link: "/glossary/" },
          ],
        },
        {
          label: "Develop",
          items: [
            { label: "Testing", link: "/testing/" },
            { label: "Contributing", link: "/contribute/" },
            { label: "Deployment", link: "/deployment/" },
            { label: "Code of conduct", link: "/code-of-conduct/" },
          ],
        },
      ],
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/Jumace/repocrumbs",
        },
      ],
    }),
  ],
});
