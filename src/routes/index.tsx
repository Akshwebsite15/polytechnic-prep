import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bihar Polytechnic Hub — Notes, PYQs, AI Tutor for SBTE Students" },
      {
        name: "description",
        content:
          "Free study hub for Bihar polytechnic (SBTE) students: shared notes, previous year questions, syllabus, attendance & CGPA tools, and an AI tutor.",
      },
      { property: "og:title", content: "Bihar Polytechnic Hub — Notes, PYQs, AI Tutor for SBTE Students" },
      {
        property: "og:description",
        content:
          "Free study hub for Bihar polytechnic (SBTE) students: shared notes, previous year questions, syllabus, attendance & CGPA tools, and an AI tutor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IndexRedirect,
});

function IndexRedirect() {
  useEffect(() => {
    window.location.replace("/pp/index.html");
  }, []);
  return (
    <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, sans-serif", color: "#555" }}>
      Loading Bihar Polytechnic Hub…
    </div>
  );
}
