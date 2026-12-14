use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const CSP: &str = concat!(
    "default-src 'self'; ",
    "script-src 'self' https://static.cloudflareinsights.com; ",
    "style-src 'self' 'unsafe-inline'; img-src 'self' data:; ",
    "connect-src 'self' https://cloudflareinsights.com; ",
    "base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
);

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn iso(t: u64) -> String {
    let days = (t / 86400) as i64;
    let secs = t % 86400;
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.000Z",
        y,
        m,
        d,
        secs / 3600,
        secs / 60 % 60,
        secs % 60
    )
}

struct Cfg {
    root: PathBuf,
    site: String,
    chronos: String,
    market: String,
    llm: String,
    user: String,
    repos: Vec<String>,
    cache: u64,
    host: String,
    port: u16,
}

fn find_root() -> PathBuf {
    if let Ok(c) = std::env::current_dir() {
        if c.join("frontend/index.html").exists() {
            return c;
        }
    }
    if let Ok(e) = std::env::current_exe() {
        for p in e.ancestors() {
            if p.join("frontend/index.html").exists() {
                return p.to_path_buf();
            }
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

fn load_env(root: &Path) -> HashMap<String, String> {
    let mut m: HashMap<String, String> = std::env::vars().collect();
    if let Ok(s) = std::fs::read_to_string(root.join(".env")) {
        for line in s.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let line = line.strip_prefix("export ").unwrap_or(line);
            if let Some((k, v)) = line.split_once('=') {
                let v = v.trim();
                let quoted = v.len() >= 2
                    && ((v.starts_with('"') && v.ends_with('"'))
                        || (v.starts_with('\'') && v.ends_with('\'')));
                let v = if quoted { &v[1..v.len() - 1] } else { v };
                m.entry(k.trim().to_string())
                    .or_insert_with(|| v.to_string());
            }
        }
    }
    m
}

fn env_get(m: &HashMap<String, String>, k: &str, d: &str) -> String {
    match m.get(k) {
        Some(v) if !v.trim().is_empty() => v.trim().to_string(),
        _ => d.to_string(),
    }
}

fn env_url(m: &HashMap<String, String>, k: &str, d: &str) -> String {
    let v = env_get(m, k, d);
    let scheme = v.starts_with("http://") || v.starts_with("https://");
    let bad = v.chars().any(|c| c.is_whitespace() || c.is_control());
    let host = v
        .split("://")
        .nth(1)
        .unwrap_or("")
        .split(['/', '?', '#'])
        .next()
        .unwrap_or("");
    if !scheme || bad || host.is_empty() {
        eprintln!("{} tidak valid, memakai nilai bawaan", k);
        return d.to_string();
    }
    v.strip_suffix('/').unwrap_or(&v).to_string()
}

impl Cfg {
    fn load() -> Self {
        let root = find_root();
        let m = load_env(&root);
        let user0 = env_get(&m, "GITHUB_USERNAME", "thor726");
        let user_ok =
            !user0.is_empty() && user0.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
        let repos = env_get(
            &m,
            "GITHUB_REPOS",
            "Thor-agent,thor-portfolio,thorhub-ui,Thor-agent-Mobile",
        )
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
        let cache0 = env_get(&m, "CACHE_SECONDS", "300")
            .parse::<f64>()
            .unwrap_or(300.0);
        let cache = if cache0.is_finite() && (10.0..=3600.0).contains(&cache0) {
            cache0 as u64
        } else {
            300
        };
        Self {
            site: env_url(&m, "SITE_URL", "https://me.thoragent.web.id"),
            chronos: env_url(&m, "CHRONOS_URL", "https://botdc.thormarket.site"),
            market: env_url(&m, "MARKET_URL", "https://www.thormarket.site"),
            llm: env_url(&m, "LLM_URL", "https://llm.thormarket.site"),
            user: if user_ok { user0 } else { "thor726".into() },
            repos,
            cache,
            host: env_get(&m, "HOST", "127.0.0.1"),
            port: m
                .get("PORT")
                .and_then(|v| v.trim().parse().ok())
                .unwrap_or(3000),
            root,
        }
    }

    fn render(&self, s: &str) -> String {
        s.replace("https://me.thoragent.web.id", &self.site)
            .replace("https://botdc.thormarket.site", &self.chronos)
            .replace("https://www.thormarket.site", &self.market)
            .replace("https://llm.thormarket.site", &self.llm)
            .replace("thor726", &self.user)
    }
}

enum J {
    S(String),
    B(bool),
    A(Vec<J>),
    O(Vec<(String, J)>),
    X,
}

impl J {
    fn get(&self, k: &str) -> Option<&J> {
        if let J::O(o) = self {
            o.iter().find(|(a, _)| a == k).map(|(_, v)| v)
        } else {
            None
        }
    }

    fn s(&self) -> Option<&str> {
        if let J::S(s) = self {
            Some(s)
        } else {
            None
        }
    }

    fn b(&self) -> bool {
        matches!(self, J::B(true))
    }

    fn a(&self) -> Option<&Vec<J>> {
        if let J::A(a) = self {
            Some(a)
        } else {
            None
        }
    }
}

struct P {
    c: Vec<char>,
    i: usize,
}

impl P {
    fn ws(&mut self) {
        while self.i < self.c.len() && self.c[self.i].is_whitespace() {
            self.i += 1;
        }
    }

    fn peek(&mut self) -> Option<char> {
        self.ws();
        self.c.get(self.i).copied()
    }

    fn eat(&mut self, c: char) -> bool {
        if self.peek() == Some(c) {
            self.i += 1;
            true
        } else {
            false
        }
    }

    fn hex4(&mut self) -> Option<u32> {
        let mut n = 0;
        for _ in 0..4 {
            let c = *self.c.get(self.i)?;
            self.i += 1;
            n = n * 16 + c.to_digit(16)?;
        }
        Some(n)
    }

    fn string(&mut self) -> Option<String> {
        if !self.eat('"') {
            return None;
        }
        let mut s = String::new();
        loop {
            let ch = *self.c.get(self.i)?;
            self.i += 1;
            match ch {
                '"' => break,
                '\\' => {
                    let e = *self.c.get(self.i)?;
                    self.i += 1;
                    match e {
                        '"' => s.push('"'),
                        '\\' => s.push('\\'),
                        '/' => s.push('/'),
                        'b' => s.push('\u{8}'),
                        'f' => s.push('\u{c}'),
                        'n' => s.push('\n'),
                        'r' => s.push('\r'),
                        't' => s.push('\t'),
                        'u' => {
                            let h = self.hex4()?;
                            if (0xD800..0xDC00).contains(&h)
                                && self.c.get(self.i) == Some(&'\\')
                                && self.c.get(self.i + 1) == Some(&'u')
                            {
                                self.i += 2;
                                let l = self.hex4()?;
                                let n = 0x10000 + ((h - 0xD800) << 10) + l.saturating_sub(0xDC00);
                                s.push(char::from_u32(n).unwrap_or('\u{fffd}'));
                            } else {
                                s.push(char::from_u32(h).unwrap_or('\u{fffd}'));
                            }
                        }
                        _ => return None,
                    }
                }
                _ => s.push(ch),
            }
        }
        Some(s)
    }

    fn val(&mut self) -> Option<J> {
        match self.peek()? {
            '{' => {
                self.i += 1;
                let mut o = Vec::new();
                if self.eat('}') {
                    return Some(J::O(o));
                }
                loop {
                    let k = self.string()?;
                    if !self.eat(':') {
                        return None;
                    }
                    let v = self.val()?;
                    o.push((k, v));
                    if self.eat('}') {
                        break;
                    }
                    if !self.eat(',') {
                        return None;
                    }
                }
                Some(J::O(o))
            }
            '[' => {
                self.i += 1;
                let mut a = Vec::new();
                if self.eat(']') {
                    return Some(J::A(a));
                }
                loop {
                    a.push(self.val()?);
                    if self.eat(']') {
                        break;
                    }
                    if !self.eat(',') {
                        return None;
                    }
                }
                Some(J::A(a))
            }
            '"' => self.string().map(J::S),
            _ => {
                let st = self.i;
                while self.i < self.c.len()
                    && !matches!(self.c[self.i], ',' | '}' | ']')
                    && !self.c[self.i].is_whitespace()
                {
                    self.i += 1;
                }
                let w: String = self.c[st..self.i].iter().collect();
                match w.as_str() {
                    "true" => Some(J::B(true)),
                    "false" => Some(J::B(false)),
                    "" => None,
                    _ => Some(J::X),
                }
            }
        }
    }
}

fn parse(s: &str) -> Option<J> {
    let mut p = P {
        c: s.chars().collect(),
        i: 0,
    };
    p.val()
}

fn esc(s: &str) -> String {
    let mut o = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            '\n' => o.push_str("\\n"),
            '\r' => o.push_str("\\r"),
            '\t' => o.push_str("\\t"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}

fn opt(v: Option<&str>) -> String {
    v.map(esc).unwrap_or_else(|| "null".into())
}

#[derive(Default)]
struct Cache {
    m: Mutex<(Option<String>, u64, u64)>,
}

impl Cache {
    fn get<F: FnOnce() -> Option<String>>(&self, ttl: u64, f: F) -> Option<String> {
        let mut g = self.m.lock().unwrap();
        let t = now();
        if g.0.is_some() && t.saturating_sub(g.1) < ttl {
            return g.0.clone();
        }
        if g.2 > 0 && t.saturating_sub(g.2) < 60 {
            return g.0.clone();
        }
        match f() {
            Some(v) => {
                g.0 = Some(v);
                g.1 = now();
                g.2 = 0;
            }
            None => g.2 = now(),
        }
        g.0.clone()
    }
}

struct App {
    cfg: Cfg,
    gh: Cache,
    st: Cache,
    et: Mutex<HashMap<String, (String, String)>>,
}

impl App {
    fn fetch(&self, url: &str, accept: &str) -> Option<String> {
        let old = self.et.lock().unwrap().get(url).cloned();
        let mut c = Command::new("curl");
        c.args([
            "-sS",
            "-L",
            "-m",
            "6",
            "-A",
            "thor-portfolio",
            "-i",
            "-H",
            &format!("Accept: {}", accept),
        ]);
        if let Some((e, _)) = &old {
            c.args(["-H", &format!("If-None-Match: {}", e)]);
        }
        let out = c.arg(url).output().ok()?;
        if !out.status.success() {
            return None;
        }
        let mut s = String::from_utf8_lossy(&out.stdout).into_owned();
        loop {
            let p = s.find("\r\n\r\n")?;
            let head = s[..p].to_string();
            let body = s[p + 4..].to_string();
            let code: u32 = head.split_whitespace().nth(1)?.parse().ok()?;
            if (300..400).contains(&code) && code != 304 && body.starts_with("HTTP/") {
                s = body;
                continue;
            }
            if code == 304 {
                return old.map(|(_, b)| b);
            }
            if !(200..300).contains(&code) {
                return None;
            }
            for line in head.lines() {
                if let Some((k, v)) = line.split_once(':') {
                    if k.eq_ignore_ascii_case("etag") {
                        self.et
                            .lock()
                            .unwrap()
                            .insert(url.to_string(), (v.trim().to_string(), body.clone()));
                    }
                }
            }
            return Some(body);
        }
    }

    fn github(&self) -> Option<String> {
        let u = &self.cfg.user;
        let (html, repos_s, events_s) = std::thread::scope(|s| {
            let a = s.spawn(|| {
                self.fetch(
                    &format!("https://github.com/users/{}/contributions", u),
                    "text/html",
                )
            });
            let b = s.spawn(|| {
                self.fetch(
                    &format!(
                        "https://api.github.com/users/{}/repos?per_page=100&sort=updated",
                        u
                    ),
                    "application/vnd.github+json",
                )
            });
            let c = s.spawn(|| {
                self.fetch(
                    &format!(
                        "https://api.github.com/users/{}/events/public?per_page=30",
                        u
                    ),
                    "application/vnd.github+json",
                )
            });
            (
                a.join().ok().flatten(),
                b.join().ok().flatten(),
                c.join().ok().flatten(),
            )
        });
        let html = html?;
        let repos_j = parse(&repos_s?)?;
        let events_j = parse(&events_s?)?;
        let repos = repos_j.a()?;
        let events = events_j.a()?;
        let idx = html.find("in the last year")?;
        let total: u64 = html[..idx].split_whitespace().rev().find_map(|w| {
            let w = w.trim_matches(|c: char| !c.is_ascii_digit() && c != ',');
            if w.chars().any(|c| c.is_ascii_digit())
                && w.chars().all(|c| c.is_ascii_digit() || c == ',')
            {
                w.replace(',', "").parse().ok()
            } else {
                None
            }
        })?;
        let mut days = BTreeMap::new();
        let mut rest = html.as_str();
        while let Some(p) = rest.find("data-date=\"") {
            rest = &rest[p + 11..];
            if rest.len() < 10 {
                break;
            }
            let date = &rest[..10];
            let end = rest.find('>').unwrap_or(rest.len());
            let tag = &rest[..end];
            if let Some(q) = tag.find("data-level=\"") {
                if let Some(l) = tag[q + 12..].chars().next().and_then(|c| c.to_digit(10)) {
                    if l <= 4 {
                        days.insert(date.to_string(), l);
                    }
                }
            }
            rest = &rest[end..];
        }
        if total == 0 || days.len() < 300 {
            return None;
        }
        let own: Vec<&J> = repos
            .iter()
            .filter(|r| !r.get("fork").map(|v| v.b()).unwrap_or(false))
            .collect();
        let names: HashSet<&str> = own
            .iter()
            .filter_map(|r| r.get("name").and_then(|v| v.s()))
            .collect();
        let mut acts: Vec<(String, String, String)> = Vec::new();
        for e in events {
            let ty = e.get("type").and_then(|v| v.s()).unwrap_or("");
            let kind = match ty {
                "PushEvent" => "Push",
                "IssuesEvent" => "Issue",
                "IssueCommentEvent" => "Komentar issue",
                "PullRequestEvent" => "Pull request",
                "ReleaseEvent" => "Rilis",
                "CreateEvent" => {
                    if e.get("payload")
                        .and_then(|p| p.get("ref_type"))
                        .and_then(|v| v.s())
                        == Some("repository")
                    {
                        "Repo dibuat"
                    } else {
                        "Branch/tag dibuat"
                    }
                }
                _ => continue,
            };
            let full = e
                .get("repo")
                .and_then(|r| r.get("name"))
                .and_then(|v| v.s())
                .unwrap_or("");
            let repo = full.strip_prefix(&format!("{}/", u)).unwrap_or(full);
            if !names.contains(repo) {
                continue;
            }
            let at = e.get("created_at").and_then(|v| v.s()).unwrap_or("");
            acts.push((kind.to_string(), repo.to_string(), at.to_string()));
        }
        acts.sort_by(|a, b| b.2.cmp(&a.2));
        let mut seen = HashSet::new();
        acts.retain(|a| {
            seen.insert(format!(
                "{}|{}|{}",
                a.0,
                a.1,
                a.2.chars().take(10).collect::<String>()
            ))
        });
        acts.truncate(5);
        let mut o = format!(
            "{{\"ok\":true,\"fetchedAt\":{},\"total\":{},\"days\":[",
            esc(&iso(now())),
            total
        );
        for (i, (d, l)) in days.iter().enumerate() {
            if i > 0 {
                o.push(',');
            }
            o.push_str(&format!("{{\"d\":{},\"l\":{}}}", esc(d), l));
        }
        o.push_str("],\"activity\":[");
        for (i, a) in acts.iter().enumerate() {
            if i > 0 {
                o.push(',');
            }
            o.push_str(&format!(
                "{{\"kind\":{},\"repo\":{},\"at\":{}}}",
                esc(&a.0),
                esc(&a.1),
                esc(&a.2)
            ));
        }
        o.push_str("],\"repos\":[");
        let mut first = true;
        for name in &self.cfg.repos {
            if let Some(r) = own
                .iter()
                .find(|r| r.get("name").and_then(|v| v.s()) == Some(name.as_str()))
            {
                if !first {
                    o.push(',');
                }
                first = false;
                o.push_str(&format!(
            "{{\"name\":{},\"description\":{},\"language\":{},\"updatedAt\":{},\"url\":{}}}",
            esc(name),
            opt(r.get("description").and_then(|v| v.s())),
            opt(r.get("language").and_then(|v| v.s())),
            opt(r.get("updated_at").and_then(|v| v.s())),
            opt(r.get("html_url").and_then(|v| v.s()))
        ));
            }
        }
        o.push_str("]}");
        Some(o)
    }

    fn status(&self) -> Option<String> {
        let sites = [
            ("chronos", self.cfg.chronos.clone()),
            ("llm", self.cfg.llm.clone()),
            ("market", self.cfg.market.clone()),
        ];
        let res: Vec<(&str, bool)> = std::thread::scope(|s| {
            let hs: Vec<_> = sites
                .iter()
                .map(|(id, url)| {
                    s.spawn(move || {
                        let out = Command::new("curl")
                            .args([
                                "-s",
                                "-o",
                                "/dev/null",
                                "-L",
                                "-m",
                                "6",
                                "-A",
                                "thor-portfolio",
                                "-w",
                                "%{http_code}",
                            ])
                            .arg(url)
                            .output();
                        let code = out
                            .ok()
                            .and_then(|o| String::from_utf8(o.stdout).ok())
                            .and_then(|v| v.trim().parse::<u32>().ok())
                            .unwrap_or(0);
                        (*id, (200..300).contains(&code))
                    })
                })
                .collect();
            hs.into_iter()
                .map(|h| h.join().unwrap_or(("", false)))
                .collect()
        });
        let mut o = format!(
            "{{\"ok\":true,\"checkedAt\":{},\"sites\":[",
            esc(&iso(now()))
        );
        for (i, (id, online)) in res.iter().enumerate() {
            if i > 0 {
                o.push(',');
            }
            o.push_str(&format!("{{\"id\":{},\"online\":{}}}", esc(id), online));
        }
        o.push_str("]}");
        Some(o)
    }

    fn serve_static(&self, s: &mut TcpStream, head: bool, path: &str) {
        let name = if path == "/" { "/index.html" } else { path };
        let mut parts: Vec<String> = Vec::new();
        for c in Path::new(name).components() {
            match c {
                Component::RootDir | Component::CurDir => {}
                Component::ParentDir => {
                    if parts.pop().is_none() {
                        return text(s, head, 403, "Forbidden");
                    }
                }
                Component::Normal(v) => parts.push(v.to_string_lossy().into_owned()),
                Component::Prefix(_) => return text(s, head, 403, "Forbidden"),
            }
        }
        if parts.is_empty() {
            return text(s, head, 403, "Forbidden");
        }
        let front = self.cfg.root.join("frontend");
        let mut file = front.clone();
        for p in &parts {
            file.push(p);
        }
        if let (Ok(f), Ok(r)) = (file.canonicalize(), front.canonicalize()) {
            if !f.starts_with(&r) {
                return text(s, head, 403, "Forbidden");
            }
        }
        let ext = file
            .extension()
            .and_then(|v| v.to_str())
            .unwrap_or("")
            .to_lowercase();
        let ctype = match ext.as_str() {
            "html" => "text/html; charset=utf-8",
            "css" => "text/css; charset=utf-8",
            "js" => "text/javascript; charset=utf-8",
            "json" => "application/json; charset=utf-8",
            "txt" => "text/plain; charset=utf-8",
            "xml" => "application/xml; charset=utf-8",
            "png" => "image/png",
            "jpg" => "image/jpeg",
            "svg" => "image/svg+xml",
            "ico" => "image/x-icon",
            "webmanifest" => "application/manifest+json; charset=utf-8",
            _ => "application/octet-stream",
        };
        let cache = match ext.as_str() {
            "png" | "jpg" | "svg" | "ico" => "public, max-age=86400",
            "css" | "js" => "public, max-age=3600",
            _ => "no-cache",
        };
        match std::fs::read(&file) {
            Ok(b) => {
                if matches!(ext.as_str(), "html" | "txt" | "xml") {
                    let t = self.cfg.render(&String::from_utf8_lossy(&b));
                    send(s, head, 200, ctype, cache, t.as_bytes());
                } else {
                    send(s, head, 200, ctype, cache, &b);
                }
            }
            Err(_) => match std::fs::read_to_string(front.join("404.html")) {
                Ok(t) => {
                    let t = self.cfg.render(&t);
                    send(
                        s,
                        head,
                        404,
                        "text/html; charset=utf-8",
                        "no-cache",
                        t.as_bytes(),
                    );
                }
                Err(_) => text(s, head, 404, "Not Found"),
            },
        }
    }
}

fn send(s: &mut TcpStream, head: bool, code: u32, ctype: &str, cache: &str, body: &[u8]) {
    let reason = match code {
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        _ => "OK",
    };
    let mut h = format!("HTTP/1.1 {} {}\r\n", code, reason);
    h.push_str(&format!("Content-Type: {}\r\n", ctype));
    h.push_str(&format!("Cache-Control: {}\r\n", cache));
    h.push_str("X-Content-Type-Options: nosniff\r\n");
    h.push_str("X-Frame-Options: DENY\r\n");
    h.push_str("Referrer-Policy: same-origin\r\n");
    h.push_str(&format!("Content-Security-Policy: {}\r\n", CSP));
    h.push_str(&format!("Content-Length: {}\r\n", body.len()));
    h.push_str("Connection: close\r\n\r\n");
    let _ = s.write_all(h.as_bytes());
    if !head {
        let _ = s.write_all(body);
    }
}

fn text(s: &mut TcpStream, head: bool, code: u32, msg: &str) {
    send(
        s,
        head,
        code,
        "text/plain; charset=utf-8",
        "no-cache",
        msg.as_bytes(),
    );
}

fn json(s: &mut TcpStream, head: bool, body: String) {
    let b = body + "\n";
    send(
        s,
        head,
        200,
        "application/json; charset=utf-8",
        "no-cache",
        b.as_bytes(),
    );
}

fn decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut o = Vec::new();
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            if i + 2 >= b.len() {
                return None;
            }
            let h = std::str::from_utf8(&b[i + 1..i + 3]).ok()?;
            o.push(u8::from_str_radix(h, 16).ok()?);
            i += 3;
        } else {
            o.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(o).ok()
}

fn handle(app: Arc<App>, mut s: TcpStream) {
    let _ = s.set_read_timeout(Some(Duration::from_secs(10)));
    let _ = s.set_write_timeout(Some(Duration::from_secs(10)));
    let mut buf = Vec::new();
    let mut tmp = [0u8; 4096];
    while buf.len() < 16384 && !buf.windows(4).any(|w| w == b"\r\n\r\n") {
        match s.read(&mut tmp) {
            Ok(0) => break,
            Ok(n) => buf.extend_from_slice(&tmp[..n]),
            Err(_) => return,
        }
    }
    let req = String::from_utf8_lossy(&buf);
    let line = req.lines().next().unwrap_or("");
    let mut it = line.split_whitespace();
    let method = it.next().unwrap_or("");
    let target = it.next().unwrap_or("/");
    let head = method == "HEAD";
    if method != "GET" && !head {
        return text(&mut s, false, 405, "Method Not Allowed");
    }
    let mut p = target;
    if let Some(rest) = p
        .strip_prefix("http://")
        .or_else(|| p.strip_prefix("https://"))
    {
        p = rest.find('/').map(|i| &rest[i..]).unwrap_or("/");
    }
    let p = p.split(['?', '#']).next().unwrap_or("/");
    let path = match decode(p) {
        Some(v) => v,
        None => return text(&mut s, head, 400, "Bad Request"),
    };
    if !path.starts_with('/') || path.contains('\0') {
        return text(&mut s, head, 400, "Bad Request");
    }
    match path.as_str() {
        "/health" => json(&mut s, head, "{\"ok\":true}".into()),
        "/api/github" => {
            let v = app
                .gh
                .get(app.cfg.cache, || app.github())
                .unwrap_or_else(|| "{\"ok\":false}".into());
            json(&mut s, head, v);
        }
        "/api/status" => {
            let v = app
                .st
                .get(app.cfg.cache, || app.status())
                .unwrap_or_else(|| "{\"ok\":false}".into());
            json(&mut s, head, v);
        }
        _ => app.serve_static(&mut s, head, &path),
    }
}

fn main() {
    let cfg = Cfg::load();
    let addr = format!("{}:{}", cfg.host, cfg.port);
    let listener = TcpListener::bind(&addr).expect("bind");
    println!("thor-portfolio listening on {}", addr);
    let app = Arc::new(App {
        cfg,
        gh: Cache::default(),
        st: Cache::default(),
        et: Mutex::new(HashMap::new()),
    });
    let active = Arc::new(AtomicUsize::new(0));
    for stream in listener.incoming() {
        if let Ok(s) = stream {
            if active.load(Ordering::SeqCst) >= 64 {
                continue;
            }
            active.fetch_add(1, Ordering::SeqCst);
            let app = app.clone();
            let active = active.clone();
            std::thread::spawn(move || {
                handle(app, s);
                active.fetch_sub(1, Ordering::SeqCst);
            });
        }
    }
}
