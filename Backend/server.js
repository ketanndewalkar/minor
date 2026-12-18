require("dotenv").config();
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { PRESET_SCHOLARS } = require("./services/presets");
const { searchScholars } = require("./services/scholarSearch");
const {
  fetchGoogleScholarProfile,
  fetchOpenAlexProfile,
  fetchSemanticScholarProfile,
  fetchOrcidProfile,
  fetchCrossrefAuthorProfile,
} = require("./services/scholarScraper");
const { enrichPublicationsBatch } = require("./services/indexingService");
const {
  generateScholarExcel,
  generatePublicationsCsv,
} = require("./services/excelExporter");

const app = express();
const PORT = process.env.PORT || 5000;

app.set("trust proxy", 1);

const rawCorsOrigin = process.env.CORS_ORIGIN;
const corsOrigin =
  !rawCorsOrigin || rawCorsOrigin.trim() === "*"
    ? "*"
    : rawCorsOrigin
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

app.use(
  cors({
    origin: corsOrigin,
    credentials: corsOrigin !== "*",
  }),
);
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// Serve frontend build if available
const publicPath = path.join(__dirname, "..", "Frontend", "dist");
app.use(express.static(publicPath));

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    providers: {
      serpapi: Boolean(process.env.SERPAPI_KEY),
      elsevier: Boolean(process.env.ELSEVIER_API_KEY),
      openalex: Boolean(process.env.OPENALEX_API_KEY),
    },
  });
});

// Get preset demo scholars
app.get("/api/presets", (req, res) => {
  res.json({ success: true, presets: PRESET_SCHOLARS });
});

// Search scholars
app.get("/api/search", async (req, res) => {
  const query = req.query.q || "";
  if (!query.trim()) {
    return res.status(400).json({ error: 'Query parameter "q" is required' });
  }

  try {
    const searchResult = await searchScholars(query);
    res.json({ success: true, ...searchResult });
  } catch (error) {
    console.error("Search error:", error);
    res
      .status(500)
      .json({ error: "Failed to search scholars", details: error.message });
  }
});

// Get Scholar details
app.get("/api/scholar/:id", async (req, res) => {
  const { id } = req.params;
  const type = req.query.type || "scholar";
  const refresh = req.query.refresh === "1" || req.query.refresh === "true";
  const fallbackName = req.query.name || "";

  if (!id) {
    return res.status(400).json({ error: "Scholar ID is required" });
  }

  try {
    let profileData;

    if (type === "openalex" || /^A\d{6,}$/.test(id)) {
      profileData = await fetchOpenAlexProfile(id, { refresh });
    } else if (type === "semanticscholar") {
      profileData = await fetchSemanticScholarProfile(id, { refresh });
    } else if (
      type === "orcid" ||
      /^\d{4}-\d{4}-\d{4}-\d{3}[0-9X]$/i.test(id)
    ) {
      profileData = await fetchOrcidProfile(id, { refresh });
    } else if (type === "crossref-author") {
      profileData = await fetchCrossrefAuthorProfile(id, { refresh });
    } else {
      try {
        profileData = await fetchGoogleScholarProfile(id, { refresh });
      } catch (scholarErr) {
        console.warn(
          `Scholar scraping failed for ${id}, attempting academic API fallback...`,
        );
        const preset = PRESET_SCHOLARS.find((p) => p.id === id);
        const searchName = preset?.name || fallbackName;
        if (searchName) {
          const fallbackSearch = await searchScholars(searchName);
          const oaMatch = fallbackSearch.results.find(
            (r) => r.type === "openalex",
          );
          const s2Match = fallbackSearch.results.find(
            (r) => r.type === "semanticscholar",
          );
          const orcidMatch = fallbackSearch.results.find(
            (r) => r.type === "orcid",
          );

          if (oaMatch) {
            try {
              profileData = await fetchOpenAlexProfile(oaMatch.id, { refresh });
              profileData.source =
                "OpenAlex Fallback (Google Scholar unavailable)";
              profileData.partialReason = scholarErr.message;
            } catch {
              // Fall through
            }
          }
          if (!profileData && s2Match) {
            try {
              profileData = await fetchSemanticScholarProfile(s2Match.id, {
                refresh,
              });
              profileData.source =
                "Semantic Scholar Fallback (Google Scholar unavailable)";
              profileData.partialReason = scholarErr.message;
            } catch {
              // Fall through
            }
          }
          if (!profileData && orcidMatch) {
            try {
              profileData = await fetchOrcidProfile(orcidMatch.id, { refresh });
              profileData.source =
                "ORCID + Crossref Fallback (Google Scholar unavailable)";
              profileData.partialReason = scholarErr.message;
            } catch {
              // Fall through
            }
          }
          if (!profileData) {
            profileData = await fetchCrossrefAuthorProfile(searchName, {
              refresh,
            });
            profileData.partialReason = scholarErr.message;
          }
          if (profileData && preset?.avatar) {
            profileData.avatar = preset.avatar;
          }
        }
        if (!profileData) throw scholarErr;
      }
    }

    res.json({ success: true, data: profileData });
  } catch (error) {
    console.error("Fetch profile error:", error);
    res.status(500).json({
      error: "Failed to retrieve scholar profile",
      details: error.message,
    });
  }
});

// On-demand SCIE / Scopus + Crossref/OpenAlex enrichment for remaining publications
app.post("/api/scholar/enrich", async (req, res) => {
  try {
    const { publications, maxExternal = 60 } = req.body || {};
    if (!Array.isArray(publications)) {
      return res.status(400).json({ error: "publications array is required" });
    }

    const enriched = await enrichPublicationsBatch(publications, {
      maxExternal: Math.min(Number(maxExternal) || 60, 150),
      concurrency: 5,
    });

    res.json({ success: true, publications: enriched });
  } catch (error) {
    console.error("Enrichment error:", error);
    res
      .status(500)
      .json({ error: "Failed to enrich publications", details: error.message });
  }
});

// Export to Excel (.xlsx)
app.post("/api/export/excel", async (req, res) => {
  try {
    const scholar = req.body;
    if (!scholar || !scholar.name) {
      return res.status(400).json({
        error: "Valid scholar profile data is required in request body",
      });
    }

    const workbook = await generateScholarExcel(scholar);
    const safeName = (scholar.name || "Scholar").replace(
      /[^a-zA-Z0-9_-]/g,
      "_",
    );
    const filename = `${safeName}_Citations_Report.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("Excel generation error:", error);
    res
      .status(500)
      .json({ error: "Failed to generate Excel file", details: error.message });
  }
});

// Export to CSV
app.post("/api/export/csv", (req, res) => {
  try {
    const scholar = req.body;
    if (!scholar || !scholar.name) {
      return res
        .status(400)
        .json({ error: "Valid scholar profile data is required" });
    }

    const csvContent = generatePublicationsCsv(scholar);
    const safeName = (scholar.name || "Scholar").replace(
      /[^a-zA-Z0-9_-]/g,
      "_",
    );
    const filename = `${safeName}_Publications.csv`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csvContent);
  } catch (error) {
    console.error("CSV generation error:", error);
    res.status(500).json({ error: "Failed to generate CSV file" });
  }
});

// SPA fallback for client-side routing when Frontend build is present
const indexHtmlPath = path.join(publicPath, "index.html");
if (fs.existsSync(indexHtmlPath)) {
  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api")) {
      return res.sendFile(indexHtmlPath);
    }
    next();
  });
}

// Start Server
app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Scholar Analytics & Exporter Server running on port ${PORT}`,
  );
});
