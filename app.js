import "dotenv/config";
import express from "express";
import axios from "axios";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("❌ EROARE: Lipsesc variabilele de mediu din fișierul .env!");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(__dirname));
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
// RUTE NAVIGARE PAGINI
// =========================================================================
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// NOU: Ruta pentru noua pagină de administrare
app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "admin.html"));
});

// =========================================================================
// RUTE RESTful API - DISPONIBILE PENTRU TESTARE ÎN POSTMAN
// =========================================================================

// 1. GET (Colecție) - Preluarea tuturor înregistrărilor
// TEST POSTMAN: GET http://localhost:5000/api/masuratori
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

// 2. GET (RUTĂ BONUS: Statistici agregate) - Genială pentru prezentare!
// TEST POSTMAN: GET http://localhost:5000/api/masuratori/statistici
app.get("/api/masuratori/statistici", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .select("magnitudine, tsunami");
    if (error) throw error;

    const total = data.length;
    if (total === 0) {
      return res
        .status(200)
        .json({ total: 0, mesaj: "Nu există date salvate în cloud." });
    }

    const magnitudini = data.map((d) => parseFloat(d.magnitudine));
    const maxMag = Math.max(...magnitudini);
    const minMag = Math.min(...magnitudini);
    const avgMag = magnitudini.reduce((a, b) => a + b, 0) / total;
    const totalTsunami = data.filter((d) => d.tsunami === 1).length;

    res.status(200).json({
      total_masuratori: total,
      magnitudine_maxima: maxMag,
      magnitudine_minima: minMag,
      magnitudine_medie: parseFloat(avgMag.toFixed(2)),
      total_alerte_tsunami: totalTsunami,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. GET (Element) - Preluarea unei singure înregistrări după ID
// TEST POSTMAN: GET http://localhost:5000/api/masuratori/1
app.get("/api/masuratori/:id", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .select("*")
      .eq("id", req.params.id)
      .single();

    if (error || !data) {
      return res.status(404).json({
        error: `Măsurătoarea cu ID-ul ${req.params.id} nu a fost găsită.`,
      });
    }
    res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. POST (Element) - Adăugarea unei măsurători noi
// TEST POSTMAN: POST http://localhost:5000/api/masuratori (cu JSON în Body)
app.post("/api/masuratori", async (req, res) => {
  const { titlu, magnitudine, latitudine, longitudine, tsunami } = req.body;

  if (
    !titlu ||
    magnitudine === undefined ||
    latitudine === undefined ||
    longitudine === undefined
  ) {
    return res
      .status(400)
      .json({ error: "Date incomplete în Body. Câmpurile sunt obligatorii." });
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
    res.status(201).json(data[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 5. PUT (Element) - Actualizarea COMPLETĂ a unui element existent
// TEST POSTMAN: PUT http://localhost:5000/api/masuratori/1 (Cere toate câmpurile în Body)
app.put("/api/masuratori/:id", async (req, res) => {
  const { titlu, magnitudine, latitudine, longitudine, tsunami } = req.body;

  if (
    !titlu ||
    magnitudine === undefined ||
    latitudine === undefined ||
    longitudine === undefined
  ) {
    return res.status(400).json({
      error:
        "Metoda PUT cere înlocuirea completă a resursei. Trimite toate câmpurile.",
    });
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
    if (!data || data.length === 0)
      return res.status(404).json({ error: "Elementul nu există." });

    res.status(200).json(data[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6. PATCH (Element - BONUS RESTful) - Actualizare PARȚIALĂ (Ex: vrei să schimbi DOAR magnitudinea)
// TEST POSTMAN: PATCH http://localhost:5000/api/masuratori/1 (Trimite doar câmpul pe care vrei să îl schimbi)
app.patch("/api/masuratori/:id", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .update(req.body) // Supabase acceptă obiecte parțiale nativ
      .eq("id", req.params.id)
      .select();

    if (error) throw error;
    if (!data || data.length === 0)
      return res
        .status(404)
        .json({ error: "Nu s-a găsit elementul pentru actualizare parțială." });

    res.status(200).json(data[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 7. DELETE (Element) - Ștergerea unui singur element după ID
// TEST POSTMAN: DELETE http://localhost:5000/api/masuratori/1
app.delete("/api/masuratori/:id", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .delete()
      .eq("id", req.params.id)
      .select();

    if (error) throw error;
    if (!data || data.length === 0)
      return res.status(404).json({ error: "Elementul nu există pe server." });

    res
      .status(200)
      .json({ message: "Măsurătoarea individuală a fost eliminată." });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 8. DELETE (Colecție) - ȘTERGEREA TUTUROR ÎNREGISTRĂRILOR (Bulk Delete)
// TEST POSTMAN: DELETE http://localhost:5000/api/masuratori
app.delete("/api/masuratori", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("masuratori")
      .delete()
      .gt("id", 0)
      .select();

    if (error) throw error;
    res.status(200).json({
      message: "Colecția a fost golită cu succes.",
      elemente_sterse: data.length,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// RUTA: Integrare Nominatim, Open-Meteo și WIKIPEDIA REST API
app.get("/api/detalii", async (req, res) => {
  const { lat, lon } = req.query;
  if (!lat || !lon)
    return res.status(400).json({ error: "Coordonatele lipsesc" });

  try {
    // 1. Date Meteo (Open-Meteo)
    const urlVreme = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
    const vremeData = (await axios.get(urlVreme)).data;

    // Configurare Headers pentru politicile API-urilor geografice
    const headers = {
      "User-Agent": "ProiectFacultateEarthMonitor/1.0 (contact@test.com)",
    };

    // 2. Date Locație (Nominatim)
    const urlLocatie = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=en`;
    const locatieData = (await axios.get(urlLocatie, { headers })).data;

    // 3. Logica Wikipedia RECONSTRUITĂ
    const address = locatieData.address || {};
    const termenCautare = address.country || address.state || address.county;
    let wikiSummary =
      "Nu am găsit informații pe Wikipedia pentru această regiune exactă.";

    if (termenCautare) {
      // Formatăm termenul (înlocuim spațiile cu underscore)
      const termenFormatat = termenCautare.replace(/ /g, "_");
      const urlWiki = `https://en.wikipedia.org/api/rest_v1/page/summary/${termenFormatat}`;

      try {
        const wikiResponse = await axios.get(urlWiki, { headers });
        if (wikiResponse.status === 200 && wikiResponse.data.extract) {
          wikiSummary = wikiResponse.data.extract;
        }
      } catch (e) {
        wikiSummary = `Am căutat '${termenCautare}', dar regiunea nu deține o pagină scurtă summary pe Wikipedia în engleză.`;
      }
    }

    // Returnăm obiectul complet, incluzând cheia 'wikipedia' cerută de index.html
    res.status(200).json({
      vreme: vremeData.current_weather || {},
      locatie: locatieData.display_name || "Locație izolată / Ocean",
      wikipedia: wikiSummary,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () =>
  console.log(`🚀 Back-office pregătit pe http://localhost:${PORT}`),
);
