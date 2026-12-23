import type { FaObject } from "../types/font-awesome";

export type CodeLanguageId =
  | "html"
  | "css"
  | "javascript"
  | "typescript"
  | "python"
  | "sql"
  | "cpp"
  | "csharp"
  | "java"
  | "go"
  | "rust"
  | "php";

export type CodeDifficulty = "beginner" | "intermediate" | "advanced";

export type CodeLanguageMeta = {
  id: CodeLanguageId;
  name: string;
  shortLabel: string;
  category: "Web & UI" | "Dasturlash" | "Tizim & Backend";
  icon: FaObject;
  accent: string;
  tagline: string;
  supportsPreview?: boolean;
};

export type CodeSnippet = {
  id: string;
  language: CodeLanguageId;
  title: string;
  filename: string;
  difficulty: CodeDifficulty;
  description: string;
  code: string;
  previewCss?: string;
  previewHtml?: string;
  isCustom?: boolean;
};

export type TokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "comment"
  | "number"
  | "tag"
  | "attr"
  | "punct";

export const CODE_LANGUAGES: CodeLanguageMeta[] = [
  {
    id: "html",
    name: "HTML5",
    shortLabel: "HTML",
    category: "Web & UI",
    icon: { variant: "brand", icon: "fa-html5" },
    accent: "#e34f26",
    tagline: "Semantik teglar, forma va jonli ko'rish",
    supportsPreview: true,
  },
  {
    id: "css",
    name: "CSS3",
    shortLabel: "CSS",
    category: "Web & UI",
    icon: { variant: "brand", icon: "fa-css3-alt" },
    accent: "#264de4",
    tagline: "Flexbox, Grid, animatsiya va jonli ko'rish",
    supportsPreview: true,
  },
  {
    id: "javascript",
    name: "JavaScript",
    shortLabel: "JS",
    category: "Web & UI",
    icon: { variant: "brand", icon: "fa-js" },
    accent: "#f7df1e",
    tagline: "Async/await, DOM va zamonaviy ES6+",
  },
  {
    id: "typescript",
    name: "TypeScript",
    shortLabel: "TS",
    category: "Web & UI",
    icon: { variant: "solid", icon: "fa-code" },
    accent: "#3178c6",
    tagline: "Generics, interfeyslar va qat'iy tiplar",
  },
  {
    id: "python",
    name: "Python",
    shortLabel: "PY",
    category: "Dasturlash",
    icon: { variant: "brand", icon: "fa-python" },
    accent: "#3776ab",
    tagline: "FastAPI, algoritmlar va ma'lumotlar",
  },
  {
    id: "sql",
    name: "SQL (Postgres)",
    shortLabel: "SQL",
    category: "Tizim & Backend",
    icon: { variant: "solid", icon: "fa-database" },
    accent: "#336791",
    tagline: "JOIN, analitika va window funksiyalar",
  },
  {
    id: "cpp",
    name: "C++",
    shortLabel: "C++",
    category: "Dasturlash",
    icon: { variant: "solid", icon: "fa-terminal" },
    accent: "#00599c",
    tagline: "Sport dasturlash, STL va algoritmlar",
  },
  {
    id: "csharp",
    name: "C#",
    shortLabel: "C#",
    category: "Dasturlash",
    icon: { variant: "solid", icon: "fa-code-branch" },
    accent: "#512bd4",
    tagline: ".NET API, LINQ va async/await",
  },
  {
    id: "java",
    name: "Java",
    shortLabel: "JAVA",
    category: "Tizim & Backend",
    icon: { variant: "brand", icon: "fa-java" },
    accent: "#ed8b00",
    tagline: "Spring Boot, Streams va OOP",
  },
  {
    id: "go",
    name: "Go (Golang)",
    shortLabel: "GO",
    category: "Tizim & Backend",
    icon: { variant: "solid", icon: "fa-bolt" },
    accent: "#00add8",
    tagline: "Goroutine, channel va tezkor server",
  },
  {
    id: "rust",
    name: "Rust",
    shortLabel: "RS",
    category: "Tizim & Backend",
    icon: { variant: "solid", icon: "fa-shield-alt" },
    accent: "#dea584",
    tagline: "Xavfsiz xotira, Result va match",
  },
  {
    id: "php",
    name: "PHP 8 / Laravel",
    shortLabel: "PHP",
    category: "Tizim & Backend",
    icon: { variant: "brand", icon: "fa-php" },
    accent: "#777bb4",
    tagline: "Laravel Controller va PDO so'rovlar",
  },
];

export const CODE_SNIPPETS: CodeSnippet[] = [
  // --- HTML ---
  {
    id: "html-hero-card",
    language: "html",
    title: "Semantik Profil Kartochkasi",
    filename: "profile-card.html",
    difficulty: "beginner",
    description: "Foydalanuvchi profili va statistikasi uchun toza HTML5 struktura.",
    code: `<article class="dev-card">
  <header class="dev-header">
    <span class="badge">PRO</span>
    <h2>Azizbek Karimov</h2>
    <p>Frontend Dasturchi · 112 WPM</p>
  </header>
  <ul class="skills">
    <li>HTML5</li>
    <li>CSS3</li>
    <li>TypeScript</li>
  </ul>
  <a href="#profile" class="btn">Natijani ko'rish</a>
</article>`,
    previewCss: `.dev-card{background:#111827;color:#f8fafc;padding:20px;border-radius:14px;border:1px solid #ff5a1f55;font-family:system-ui,sans-serif;max-width:320px}.badge{background:#ff5a1f;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px}.dev-header h2{margin:8px 0 2px;font-size:18px}.dev-header p{margin:0;color:#94a3b8;font-size:13px}.skills{display:flex;gap:8px;list-style:none;padding:0;margin:14px 0}.skills li{background:#1e293b;padding:4px 10px;border-radius:8px;font-size:12px}.btn{display:inline-block;background:#ff5a1f;color:#fff;text-decoration:none;padding:8px 14px;border-radius:8px;font-weight:600;font-size:13px}`,
  },
  {
    id: "html-login-form",
    language: "html",
    title: "Kirish Formasi (Form & Input)",
    filename: "login-form.html",
    difficulty: "intermediate",
    description: "Accessible label, placeholder va required atributlari bilan forma.",
    code: `<section class="auth-box">
  <h1>Tizimga kirish</h1>
  <form action="/login" method="POST">
    <label for="email">Email manzil</label>
    <input id="email" type="email" placeholder="user@typex.uz" required />
    <label for="pass">Parol</label>
    <input id="pass" type="password" minlength="8" required />
    <button type="submit">Kirish -></button>
  </form>
</section>`,
    previewCss: `.auth-box{background:#0f172a;color:#e2e8f0;padding:20px;border-radius:14px;font-family:system-ui,sans-serif;max-width:320px}.auth-box h1{font-size:18px;margin:0 0 12px}form{display:flex;flex-direction:column;gap:8px}label{font-size:12px;color:#94a3b8}input{padding:8px 10px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff}button{margin-top:6px;padding:9px;border:none;border-radius:8px;background:#ff5a1f;color:#fff;font-weight:700;cursor:pointer}`,
  },
  {
    id: "html-nav-header",
    language: "html",
    title: "Responsive Navbar & Table",
    filename: "dashboard-nav.html",
    difficulty: "advanced",
    description: "Navigatsiya va natijalar jadvalining kombinatsiyasi.",
    code: `<nav class="topbar">
  <strong>TypeX Studio</strong>
  <div>
    <a href="/code">Kod</a>
    <a href="/leaderboards">Reyting</a>
  </div>
</nav>
<table class="scores">
  <thead>
    <tr><th>Ism</th><th>Til</th><th>WPM</th></tr>
  </thead>
  <tbody>
    <tr><td>Sardor</td><td>HTML/CSS</td><td>104</td></tr>
    <tr><td>Madina</td><td>Python</td><td>98</td></tr>
  </tbody>
</table>`,
    previewCss: `.topbar{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#1e293b;color:#fff;border-radius:10px;font-family:system-ui,sans-serif;margin-bottom:10px}.topbar a{color:#ff5a1f;margin-left:10px;text-decoration:none;font-size:13px}.scores{width:100%;border-collapse:collapse;font-family:system-ui,sans-serif;font-size:13px;background:#0f172a;color:#e2e8f0;border-radius:10px;overflow:hidden}.scores th,.scores td{padding:8px 12px;border-bottom:1px solid #1e293b;text-align:left}.scores th{color:#94a3b8}`,
  },

  // --- CSS ---
  {
    id: "css-flex-card",
    language: "css",
    title: "Flexbox & Glassmorphism Karta",
    filename: "card.css",
    difficulty: "beginner",
    description: "Zamonaviy flex joylashuv, shaffof fon va silliq hover effekti.",
    code: `.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
  border-radius: 16px;
  background: rgba(255, 90, 31, 0.14);
  border: 1px solid #ff5a1f;
  color: #ffffff;
  transition: transform 0.25s ease;
}

.card:hover {
  transform: translateY(-4px);
}`,
    previewHtml: `<div class="card"><strong>TypeX CSS Card</strong><span>Flexbox + Glassmorphism aktiv</span></div>`,
  },
  {
    id: "css-grid-dashboard",
    language: "css",
    title: "CSS Grid Statistika Paneli",
    filename: "grid-layout.css",
    difficulty: "intermediate",
    description: "Auto-fit grid ustunlar va gradient tugma uslubi.",
    code: `.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  font-family: system-ui, sans-serif;
}

.stat-box {
  background: #1e293b;
  color: #f8fafc;
  padding: 14px;
  border-radius: 12px;
  border-left: 4px solid #ff5a1f;
  text-align: center;
}`,
    previewHtml: `<div class="stats-grid"><div class="stat-box"><b>118</b><div>WPM</div></div><div class="stat-box"><b>98%</b><div>Aniqlik</div></div><div class="stat-box"><b>#1</b><div>O'rin</div></div></div>`,
  },
  {
    id: "css-keyframes-pulse",
    language: "css",
    title: "CSS Keyframe Pulse Animatsiyasi",
    filename: "pulse.css",
    difficulty: "advanced",
    description: "Jonli holat indikatori uchun @keyframes animatsiyasi.",
    code: `@keyframes pulseGlow {
  0% { box-shadow: 0 0 0 0 rgba(255, 90, 31, 0.65); }
  70% { box-shadow: 0 0 0 14px rgba(255, 90, 31, 0); }
  100% { box-shadow: 0 0 0 0 rgba(255, 90, 31, 0); }
}

.live-pill {
  display: inline-block;
  padding: 10px 18px;
  border-radius: 999px;
  background: #ff5a1f;
  color: #ffffff;
  font-weight: 700;
  animation: pulseGlow 1.8s infinite;
}`,
    previewHtml: `<div style="padding:18px;text-align:center"><span class="live-pill">LIVE PREVIEW ACTIVE</span></div>`,
  },

  // --- JAVASCRIPT ---
  {
    id: "js-async-fetch",
    language: "javascript",
    title: "Async/Await API & Filter",
    filename: "leaderboard.js",
    difficulty: "beginner",
    description: "Serverdan reyting olish va yuqori WPM larni saralash.",
    code: `async function getTopTypists(minWpm = 60) {
  const res = await fetch("/public/leaderboards");
  if (!res.ok) {
    throw new Error("Server xatosi: " + res.status);
  }
  const { data } = await res.json();
  return data
    .filter((u) => u.wpm >= minWpm)
    .sort((a, b) => b.wpm - a.wpm)
    .slice(0, 10);
}`,
  },
  {
    id: "js-debounce",
    language: "javascript",
    title: "Debounce & Event Listener",
    filename: "debounce.js",
    difficulty: "intermediate",
    description: "Qidiruv maydonini optimallashtirish uchun debounce funksiyasi.",
    code: `function debounce(fn, delay = 250) {
  let timerId = null;
  return (...args) => {
    clearTimeout(timerId);
    timerId = setTimeout(() => fn(...args), delay);
  };
}

const onSearch = debounce((q) => {
  console.log("Qidiruv:", q.trim().toLowerCase());
}, 300);`,
  },
  {
    id: "js-wpm-calc",
    language: "javascript",
    title: "WPM va Aniqlik Kalkulyatori",
    filename: "metrics.js",
    difficulty: "advanced",
    description: "Klaviatura tezligini real vaqtda hisoblash moduli.",
    code: `export function calcTypingMetrics(correct, errors, elapsedMs) {
  const minutes = Math.max(elapsedMs / 60000, 0.01);
  const wpm = Math.round(correct / 5 / minutes);
  const total = correct + errors;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 100;
  return { wpm, cpm: Math.round(correct / minutes), accuracy };
}`,
  },

  // --- TYPESCRIPT ---
  {
    id: "ts-generic-api",
    language: "typescript",
    title: "Generic API Response & Guard",
    filename: "api-client.ts",
    difficulty: "beginner",
    description: "Qat'iy tiplangan API javoblari va Generic fetch yordamchisi.",
    code: `interface ApiResult<T> {
  ok: boolean;
  data: T;
  timestamp: number;
}

async function fetchJson<T>(url: string): Promise<ApiResult<T>> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(\`HTTP \${response.status}\`);
  }
  return (await response.json()) as ApiResult<T>;
}`,
  },
  {
    id: "ts-union-state",
    language: "typescript",
    title: "Discriminated Union State Machine",
    filename: "exam-state.ts",
    difficulty: "intermediate",
    description: "Imtihon holatlarini xatosiz boshqarish uchun TypeScript union.",
    code: `type ExamState =
  | { status: "idle"; language: string }
  | { status: "running"; startedAt: number; wpm: number }
  | { status: "finished"; wpm: number; passed: boolean };

function formatBadge(state: ExamState): string {
  switch (state.status) {
    case "idle": return \`Til: \${state.language}\`;
    case "running": return \`\${state.wpm} WPM\`;
    case "finished": return state.passed ? "O'tdi" : "Qayta urinish";
  }
}`,
  },
  {
    id: "ts-config-mapper",
    language: "typescript",
    title: "Utility Types (Pick, Partial, Record)",
    filename: "config.ts",
    difficulty: "advanced",
    description: "Record va Partial yordamida xavfsiz konfiguratsiya birlashtirish.",
    code: `type LangScore = Record<string, { bestWpm: number; runs: number }>;

function mergeProfile<T extends object>(base: T, patch: Partial<T>): T {
  return { ...base, ...patch };
}

const scores: LangScore = {
  typescript: { bestWpm: 96, runs: 14 },
  html: { bestWpm: 115, runs: 22 },
};`,
  },

  // --- PYTHON ---
  {
    id: "py-fastapi",
    language: "python",
    title: "FastAPI Endpoint & Pydantic",
    filename: "main.py",
    difficulty: "beginner",
    description: "Zamonaviy Python REST API endpoint va validatsiya modeli.",
    code: `from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class ScoreIn(BaseModel):
    username: str
    wpm: int
    accuracy: float

@app.post("/scores")
async def save_score(payload: ScoreIn):
    return {"saved": True, "wpm": payload.wpm}`,
  },
  {
    id: "py-comprehension",
    language: "python",
    title: "List Comprehension & Statistics",
    filename: "analytics.py",
    difficulty: "intermediate",
    description: "Foydalanuvchi natijalarini Pythonic usulda tahlil qilish.",
    code: `def summarize_sessions(sessions: list[dict]) -> dict:
    valid = [s["wpm"] for s in sessions if s["acc"] >= 90]
    if not valid:
        return {"avg": 0, "peak": 0}
    avg_wpm = round(sum(valid) / len(valid), 1)
    return {"avg": avg_wpm, "peak": max(valid), "count": len(valid)}`,
  },
  {
    id: "py-binary-search",
    language: "python",
    title: "Binary Search Algoritmi",
    filename: "search.py",
    difficulty: "advanced",
    description: "O(log n) murakkablikdagi klassik ikkilik qidiruv algoritmi.",
    code: `def binary_search(nums: list[int], target: int) -> int:
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`,
  },

  // --- SQL ---
  {
    id: "sql-leaderboard",
    language: "sql",
    title: "Reyting & RANK() Window Query",
    filename: "leaderboard.sql",
    difficulty: "beginner",
    description: "PostgreSQL da eng tez yozuvchilarni tartiblash so'rovi.",
    code: `SELECT
  u.name,
  r.language,
  MAX(r.wpm) AS best_wpm,
  RANK() OVER (ORDER BY MAX(r.wpm) DESC) AS position
FROM results r
JOIN users u ON u.uid = r.uid
WHERE r.acc >= 92
GROUP BY u.name, r.language
LIMIT 20;`,
  },
  {
    id: "sql-daily-stats",
    language: "sql",
    title: "Kunlik Faollik Aggregatsiyasi",
    filename: "daily_metrics.sql",
    difficulty: "intermediate",
    description: "Oxirgi 7 kun ichidagi testlar soni va o'rtacha tezlik.",
    code: `SELECT
  DATE_TRUNC('day', TO_TIMESTAMP(timestamp / 1000)) AS day,
  COUNT(*) AS total_tests,
  ROUND(AVG(wpm)::numeric, 1) AS avg_wpm
FROM results
WHERE timestamp >= EXTRACT(EPOCH FROM NOW() - INTERVAL '7 days') * 1000
GROUP BY 1
ORDER BY 1 DESC;`,
  },

  // --- C++ ---
  {
    id: "cpp-fast-sort",
    language: "cpp",
    title: "STL Vector & Lambda Sort",
    filename: "ranking.cpp",
    difficulty: "beginner",
    description: "Sport dasturlash uslubida tez kiritish/chiqarish va saralash.",
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    vector<int> wpm = {78, 114, 92, 105};
    sort(wpm.rbegin(), wpm.rend());
    for (int x : wpm) cout << x << " ";
    return 0;
}`,
  },
  {
    id: "cpp-bfs",
    language: "cpp",
    title: "Graph BFS Eng Qisqa Yo'l",
    filename: "bfs.cpp",
    difficulty: "advanced",
    description: "Queue yordamida grafda eng qisqa masofani topish.",
    code: `vector<int> bfs(int start, const vector<vector<int>>& adj) {
    vector<int> dist(adj.size(), -1);
    queue<int> q;
    dist[start] = 0;
    q.push(start);
    while (!q.empty()) {
        int u = q.front(); q.pop();
        for (int v : adj[u]) {
            if (dist[v] == -1) {
                dist[v] = dist[u] + 1;
                q.push(v);
            }
        }
    }
    return dist;
}`,
  },

  // --- C# ---
  {
    id: "csharp-linq",
    language: "csharp",
    title: "ASP.NET Minimal API & LINQ",
    filename: "ScoresEndpoint.cs",
    difficulty: "intermediate",
    description: "C# record turi va LINQ pipeline bilan API natija qaytarish.",
    code: `public record TypingScore(string User, int Wpm, double Accuracy);

app.MapGet("/api/top-scores", (List<TypingScore> scores) =>
{
    return scores
        .Where(s => s.Accuracy >= 95.0)
        .OrderByDescending(s => s.Wpm)
        .Take(10)
        .ToList();
});`,
  },

  // --- JAVA ---
  {
    id: "java-streams",
    language: "java",
    title: "Spring Controller & Java Streams",
    filename: "ScoreController.java",
    difficulty: "intermediate",
    description: "Stream API bilan ma'lumotlarni saralash va JSON qaytarish.",
    code: `@RestController
@RequestMapping("/api/scores")
public class ScoreController {
    @GetMapping("/top")
    public List<ResultDto> getTop(List<ResultDto> items) {
        return items.stream()
            .filter(r -> r.accuracy() >= 90)
            .sorted(Comparator.comparingInt(ResultDto::wpm).reversed())
            .limit(10)
            .toList();
    }
}`,
  },

  // --- GO ---
  {
    id: "go-http-handler",
    language: "go",
    title: "Go HTTP Server & JSON Response",
    filename: "server.go",
    difficulty: "intermediate",
    description: "Tezkor Go http.HandlerFunc va struct encoding.",
    code: `type Score struct {
	User string \`json:"user"\`
	WPM  int    \`json:"wpm"\`
}

func scoreHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(Score{User: "Bekzod", WPM: 108})
}`,
  },

  // --- RUST ---
  {
    id: "rust-result-match",
    language: "rust",
    title: "Rust Struct & Result Match",
    filename: "lib.rs",
    difficulty: "intermediate",
    description: "Xavfsiz xatolik tekshiruvi va Iterator metodlari.",
    code: `struct Session {
    wpm: u32,
    acc: f32,
}

fn evaluate(s: &Session) -> Result<&'static str, &'static str> {
    if s.acc < 85.0 {
        return Err("Aniqlik past");
    }
    match s.wpm {
        90..=300 => Ok("Senior daraja"),
        _ => Ok("Yaxshi natija"),
    }
}`,
  },

  // --- PHP ---
  {
    id: "php-laravel",
    language: "php",
    title: "PHP 8 / Laravel API Controller",
    filename: "ScoreController.php",
    difficulty: "intermediate",
    description: "Request validatsiyasi va Eloquent model saqlash.",
    code: `<?php
public function store(Request $request): JsonResponse
{
    $data = $request->validate([
        'language' => 'required|string|max:30',
        'wpm' => 'required|integer|min:1|max:350',
    ]);
    $score = CodeScore::create($data);
    return response()->json(['ok' => true, 'id' => $score->id]);
}`,
  },
];

const KEYWORDS_SET = new Set([
  "async",
  "await",
  "function",
  "const",
  "let",
  "var",
  "return",
  "if",
  "else",
  "switch",
  "case",
  "for",
  "while",
  "import",
  "export",
  "from",
  "throw",
  "new",
  "type",
  "interface",
  "extends",
  "as",
  "def",
  "class",
  "not",
  "and",
  "or",
  "in",
  "SELECT",
  "FROM",
  "JOIN",
  "ON",
  "WHERE",
  "GROUP",
  "BY",
  "ORDER",
  "DESC",
  "LIMIT",
  "AS",
  "OVER",
  "fn",
  "let",
  "match",
  "if",
  "struct",
  "func",
  "public",
  "private",
  "record",
  "using",
  "namespace",
  "int",
  "vector",
  "void",
  "true",
  "false",
  "null",
  "None",
  "True",
  "False",
  "Ok",
  "Err",
]);

/**
 * Computes per-character syntax highlighting kinds so each character
 * keeps accurate typing alignment while appearing in authentic IDE colors.
 */
export function classifyCodeCharacters(
  code: string,
  language: CodeLanguageId,
): TokenKind[] {
  const len = code.length;
  const kinds: TokenKind[] = new Array<TokenKind>(len).fill("plain");
  let i = 0;

  while (i < len) {
    const ch = code[i] ?? "";

    // Comments: //, #, --, /* */
    if (
      (ch === "/" && code[i + 1] === "/") ||
      (ch === "-" && code[i + 1] === "-" && language === "sql") ||
      (ch === "#" && language === "python")
    ) {
      while (i < len && code[i] !== "\n") {
        kinds[i] = "comment";
        i++;
      }
      continue;
    }

    // Strings: "...", '...', `...`
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      kinds[i] = "string";
      i++;
      while (i < len) {
        kinds[i] = "string";
        if (code[i] === "\\" && i + 1 < len) {
          i++;
          kinds[i] = "string";
          i++;
          continue;
        }
        if (code[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    // HTML Tags: <tag ...> or </tag>
    if (language === "html" && ch === "<") {
      kinds[i] = "punct";
      i++;
      if (code[i] === "/") {
        kinds[i] = "punct";
        i++;
      }
      while (i < len && /[a-zA-Z0-9-]/.test(code[i] ?? "")) {
        kinds[i] = "tag";
        i++;
      }
      continue;
    }

    // CSS property names before colon (e.g. "display:") or selectors (.card)
    if (language === "css" && (ch === "." || ch === "@" || ch === ":")) {
      kinds[i] = ch === "@" ? "keyword" : "tag";
      i++;
      while (i < len && /[a-zA-Z0-9_-]/.test(code[i] ?? "")) {
        kinds[i] = ch === "@" ? "keyword" : "tag";
        i++;
      }
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      while (i < len && /[0-9.xXa-fA-F]/.test(code[i] ?? "")) {
        kinds[i] = "number";
        i++;
      }
      continue;
    }

    // Punctuation / operators
    if (/[{}()[\]<>;:=+\-*/&|!?.,]/.test(ch)) {
      kinds[i] = "punct";
      i++;
      continue;
    }

    // Identifiers / Keywords / HTML attrs / CSS properties
    if (/[a-zA-Z_$]/.test(ch)) {
      const start = i;
      while (i < len && /[a-zA-Z0-9_$-]/.test(code[i] ?? "")) {
        i++;
      }
      const word = code.slice(start, i);
      let kind: TokenKind = "plain";
      if (KEYWORDS_SET.has(word)) {
        kind = "keyword";
      } else if (language === "html" && code[i] === "=") {
        kind = "attr";
      } else if (language === "css" && code[i] === ":") {
        kind = "attr";
      }
      for (let k = start; k < i; k++) {
        kinds[k] = kind;
      }
      continue;
    }

    i++;
  }

  return kinds;
}

export function getLanguageMeta(id: string): CodeLanguageMeta {
  return (
    CODE_LANGUAGES.find((l) => l.id === id) ?? {
      id: "html",
      name: "HTML5",
      shortLabel: "HTML",
      category: "Web & UI",
      icon: { variant: "brand", icon: "fa-html5" },
      accent: "#e34f26",
      tagline: "Semantik teglar",
      supportsPreview: true,
    }
  );
}
