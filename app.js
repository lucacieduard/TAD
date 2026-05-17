import "dotenv/config"; // <--- ADAUGĂ LINIA ASTA PE PRIMUL RÂND (Încarcă automat fișierul .env)
import express from "express";
import axios from "axios";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());

// Preluăm cheile securizate din process.env
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

// Validare rapidă ca să fim siguri că s-au încărcat
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("❌ EROARE: Lipsesc variabilele de mediu din fișierul .env!");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(__dirname));

// RUTA: Pagina principală
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// RUTA: Preluare cutremure globale (USGS) - Doar vizualizare
app.get("/api/cutremure", async (req, res) => {
  const urlUsgs =
    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson";
  try {
    const response = await axios.get(urlUsgs);
    res.status(200).json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// OPERAȚIUNI RESTful CRUD (SUPABASE CLOUD) - TEMA 2 & TEMA 3
// =========================================================================

// 1. GET (Colecție): Preluarea tuturor măsurătorilor personale
app.get("/api/masuratori", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .select("*")
      .order("id", { ascending: false });

    if (error) throw error;
    res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. GET (Element): Preluarea unei singure măsurători după ID
app.get("/api/masuratori/:id", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .select("*")
      .eq("id", req.params.id)
      .single();

    if (error || !data) {
      return res
        .status(404)
        .json({ error: "Măsurătoarea specificată nu a fost găsită." });
    }
    res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. POST (Element): Adăugarea unei măsurători noi (Validează datele conform cerințelor logice)
app.post("/api/masuratori", async (req, res) => {
  const { titlu, magnitudine, latitudine, longitudine, tsunami } = req.body;

  // Validare robustă la nivel de server (Evităm date absurde sau parțiale)
  if (
    !titlu ||
    magnitudine === undefined ||
    latitudine === undefined ||
    longitudine === undefined
  ) {
    return res.status(400).json({
      error:
        "Toate câmpurile sunt obligatorii (titlu, magnitudine, latitudine, longitudine).",
    });
  }
  if (magnitudine < 0 || magnitudine > 10) {
    return res.status(400).json({
      error: "Magnitudinea trebuie să fie o valoare logică între 0 și 10.",
    });
  }

  try {
    const { data, error } = await supabase
      .from("masuratori")
      .insert([
        {
          titlu,
          magnitudine: parseFloat(magnitudine),
          latitudine: parseFloat(latitudine),
          longitudine: parseFloat(longitudine),
          tsunami: parseInt(tsunami) || 0,
        },
      ])
      .select();

    if (error) throw error;
    res.status(201).json(data[0]); // Cod 201: Created
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. PUT (Element): Actualizarea completă a unei măsurători existente
app.put("/api/masuratori/:id", async (req, res) => {
  const { titlu, magnitudine, latitudine, longitudine, tsunami } = req.body;

  if (
    !titlu ||
    magnitudine === undefined ||
    latitudine === undefined ||
    longitudine === undefined
  ) {
    return res
      .status(400)
      .json({ error: "Date incomplete pentru actualizare." });
  }

  try {
    const { data, error } = await supabase
      .from("masuratori")
      .update({
        titlu,
        magnitudine: parseFloat(magnitudine),
        latitudine: parseFloat(latitudine),
        longitudine: parseFloat(longitudine),
        tsunami: parseInt(tsunami),
      })
      .eq("id", req.params.id)
      .select();

    if (error) throw error;
    if (!data || data.length === 0) {
      return res
        .status(404)
        .json({ error: "Nu s-a putut actualiza. Măsurătoarea nu există." });
    }
    res.status(200).json(data[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 5. DELETE (Element): Ștergerea unei anumite măsurători după ID
app.delete("/api/masuratori/:id", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .delete()
      .eq("id", req.params.id)
      .select();

    if (error) throw error;
    if (!data || data.length === 0) {
      return res
        .status(404)
        .json({ error: "Măsurătoarea nu a fost găsită pentru a fi ștearsă." });
    }
    res
      .status(200)
      .json({ message: "Măsurătoarea a fost eliminată cu succes din cloud." });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6. DELETE (Colecție): Ștergerea tuturor înregistrărilor din baza personală
app.delete("/api/masuratori", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .delete()
      .gt("id", 0) // Șterge tot ce are ID mai mare de 0
      .select();

    if (error) throw error;
    res.status(200).json({
      message: "Toate înregistrările personale au fost șterse.",
      storse: data.length,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================

// RUTA BONUS: Integrare Nominatim și Open-Meteo
app.get("/api/detalii", async (req, res) => {
  const { lat, lon } = req.query;
  if (!lat || !lon)
    return res.status(400).json({ error: "Coordonatele lipsesc" });

  try {
    const urlVreme = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
    const vremeData = (await axios.get(urlVreme)).data;

    const headers = {
      "User-Agent": "ProiectFacultateEarthMonitor/1.0 (contact@test.com)",
    };
    const urlLocatie = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=en`;
    const locatieData = (await axios.get(urlLocatie, { headers })).data;

    const address = locatieData.address || {};
    const termenCautare = address.country || address.state || address.county;
    let wikiSummary =
      "Nu am găsit informații pe Wikipedia pentru această regiune exactă.";

    if (termenCautare) {
      const urlWiki = `https://en.wikipedia.org/api/rest_v1/page/summary/${termenCautare.replace(/ /g, "_")}`;
      try {
        const wikiResponse = await axios.get(urlWiki, { headers });
        if (wikiResponse.status === 200)
          wikiSummary = wikiResponse.data.extract;
      } catch (e) {
        wikiSummary = `Am căutat '${termenCautare}', dar regiunea nu deține o pagină dedicată summary.`;
      }
    }

    res.status(200).json({
      vreme: vremeData.current_weather || {},
      locatie: locatieData.display_name || "Locație izolată / Ocean",
      wikipedia: wikiSummary,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/cauta/:query", async (req, res) => {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(req.params.query)}&format=json&limit=1`;
  try {
    const response = await axios.get(url, {
      headers: { "User-Agent": "ProiectFacultateEarthMonitor/1.0" },
    });
    if (response.data && response.data.length > 0) {
      res.status(200).json({
        lat: response.data[0].lat,
        lon: response.data[0].lon,
        name: response.data[0].display_name,
      });
    } else {
      res.status(404).json({ error: "Locația nu a fost găsită" });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => console.log(`🚀 Server pe http://localhost:${PORT}`));
