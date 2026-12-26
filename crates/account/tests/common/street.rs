//! A browser and a database in memory. The database runs the real SQL and the real migrations.

use super::{Device, ORIGIN, RP};
use account::db::{Db, Row, Sql, Val};
use account::desk::{Ask, Caps, Desk};
use account::passkey::Site;
use rusqlite::{types::Value as Cell, Connection};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::HashMap;
use std::future::Future;
use std::rc::Rc;
use std::task::{Context, Poll, Waker};

pub const SECOND: i64 = 1000;
pub const MINUTE: i64 = 60 * SECOND;
pub const HOUR: i64 = 60 * MINUTE;
pub const DAY: i64 = 24 * HOUR;
/// 25 Dec 2026, 21:30 in India.
pub const EVENING: i64 = 1_798_214_400_000;

#[derive(Clone)]
pub struct Sqlite(Rc<RefCell<Connection>>);

impl Sqlite {
    pub fn new() -> Sqlite {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch("PRAGMA foreign_keys = ON").unwrap();
        db.execute_batch(include_str!("../../../../migrations/0001_account.sql")).unwrap();
        db.execute_batch(include_str!("../../../../migrations/0002_notes.sql")).unwrap();
        Sqlite(Rc::new(RefCell::new(db)))
    }

    /// Every row of every table, as text.
    pub fn dump(&self) -> Vec<String> {
        let db = self.0.borrow();
        let mut tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").unwrap();
        let tables: Vec<String> = tables.query_map([], |r| r.get(0)).unwrap().map(Result::unwrap).collect();
        assert!(tables.len() >= 10);
        let mut all = vec![];
        for table in tables {
            let mut rows = db.prepare(&format!("SELECT * FROM {table}")).unwrap();
            let width = rows.column_count();
            let mut rows = rows.query([]).unwrap();
            while let Some(row) = rows.next().unwrap() {
                let cells: Vec<_> = (0..width).map(|i| format!("{:?}", row.get::<_, Cell>(i).unwrap())).collect();
                all.push(format!("{table}: {}", cells.join(", ")));
            }
        }
        all
    }
}

impl Db for Sqlite {
    async fn run(&self, batch: Vec<Sql>) -> Result<Vec<Vec<Row>>, String> {
        let mut db = self.0.borrow_mut();
        let step = db.transaction().unwrap();
        let mut out = vec![];
        for Sql(text, values) in batch {
            let values: Vec<Cell> = values
                .into_iter()
                .map(|v| match v {
                    Val::Null => Cell::Null,
                    // As D1 does it: a number is a float on the way in.
                    Val::Int(n) => Cell::Real(n as f64),
                    Val::Real(f) => Cell::Real(f),
                    Val::Text(s) => Cell::Text(s),
                })
                .collect();
            let mut statement = step.prepare(text).map_err(|e| format!("{e}: {text}"))?;
            let names: Vec<String> = statement.column_names().into_iter().map(String::from).collect();
            let mut rows = statement.query(rusqlite::params_from_iter(values)).map_err(|e| e.to_string())?;
            let mut found = vec![];
            while let Some(row) = rows.next().map_err(|e| format!("{e}: {text}"))? {
                let cell = |(i, name): (usize, &String)| {
                    let v = match row.get::<_, Cell>(i).unwrap() {
                        Cell::Integer(n) => Val::Int(n),
                        Cell::Real(f) => Val::Real(f),
                        Cell::Text(s) => Val::Text(s),
                        _ => Val::Null,
                    };
                    (name.clone(), v)
                };
                found.push(Row(names.iter().enumerate().map(cell).collect()));
            }
            out.push(found);
        }
        step.commit().unwrap();
        Ok(out)
    }
}

/// Nothing here waits, so one poll is enough.
pub fn now<T>(future: impl Future<Output = T>) -> T {
    match std::pin::pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(value) => value,
        Poll::Pending => panic!("the database in memory never waits"),
    }
}

pub fn desk() -> (Rc<Desk<Sqlite>>, Sqlite) {
    let db = Sqlite::new();
    let site = Site { rp_id: RP.into(), origin: ORIGIN.into() };
    let caps = Caps { account: 20_000_000, all_keys: 30_000_000 };
    (Rc::new(Desk::new(db.clone(), site, b"a secret for tests only, 32 bytes", caps)), db)
}

pub struct Browser {
    pub desk: Rc<Desk<Sqlite>>,
    pub cookies: HashMap<String, String>,
    pub origin: Option<String>,
    pub ip: String,
    pub now: i64,
}

impl Browser {
    pub fn new(desk: &Rc<Desk<Sqlite>>) -> Browser {
        Browser { desk: desk.clone(), cookies: HashMap::new(), origin: Some(ORIGIN.into()), ip: "203.0.113.7".into(), now: EVENING }
    }

    /// Sends a request and keeps the cookies. Gives the status and the body.
    pub fn call(&mut self, method: &str, link: &str, body: Value) -> (u16, Value) {
        let (path, query) = link.split_once('?').unwrap_or((link, ""));
        let ask = Ask {
            method: method.into(),
            path: path.into(),
            query: query.split('&').filter_map(|p| p.split_once('=')).map(|(a, b)| (a.into(), b.into())).collect(),
            origin: self.origin.clone(),
            cookies: Some(self.cookies.iter().map(|(n, v)| format!("{n}={v}")).collect::<Vec<_>>().join("; ")),
            address: self.desk.seal(&self.ip),
            body: if body.is_null() { vec![] } else { body.to_string().into_bytes() },
            now: self.now,
        };
        match now(self.desk.answer(&ask)) {
            Ok(answer) => {
                for line in &answer.cookies {
                    let (name, value) = line.split(';').next().unwrap().split_once('=').unwrap();
                    if line.contains("Max-Age=0") {
                        self.cookies.remove(name);
                    } else {
                        self.cookies.insert(name.into(), value.into());
                    }
                }
                (answer.status, answer.body)
            }
            Err(refusal) => {
                assert!(refusal.status() != 500, "{:?}", refusal.detail);
                (refusal.status(), refusal.body())
            }
        }
    }

    /// The same for a request that must work.
    pub fn ok(&mut self, method: &str, link: &str, body: Value) -> Value {
        let (status, body) = self.call(method, link, body);
        assert_eq!(status, 200, "{method} {link}: {body}");
        body
    }

    /// The same for a request that must be refused. Gives the reason.
    pub fn no(&mut self, method: &str, link: &str, body: Value) -> String {
        let (status, body) = self.call(method, link, body);
        assert_ne!(status, 200, "{method} {link}: {body}");
        body["error"].as_str().unwrap().into()
    }

    pub fn get(&mut self, link: &str) -> Value {
        self.ok("GET", link, Value::Null)
    }

    /// Asks for a challenge, and gives the options for the device.
    pub fn begin(&mut self, what: &str, body: Value) -> Value {
        self.ok("POST", &format!("/v1/account/{what}/begin"), body)["publicKey"].take()
    }

    /// "Save my progress", with this device.
    pub fn save(&mut self, device: &mut Device) -> Value {
        let options = self.begin("passkeys", Value::Null);
        device.user = account::passkey::unb64(options["user"]["id"].as_str().unwrap()).unwrap();
        self.ok("POST", "/v1/account/passkeys/finish", device.create(options["challenge"].as_str().unwrap()))
    }

    pub fn sign_in(&mut self, device: &Device) -> Value {
        let options = self.begin("signin", Value::Null);
        self.ok("POST", "/v1/account/signin/finish", device.get(options["challenge"].as_str().unwrap()))
    }

    pub fn play(&mut self, id: &str, scene: &str, won: bool, paid: i64) -> Value {
        self.ok("POST", "/v1/account/plays", json!({ "id": id, "city": "bengaluru", "scene": scene, "won": won, "paid": paid }))
    }
}

impl Sqlite {
    pub fn add_practice(&self) {
        self.0.borrow().execute_batch(include_str!("../../../../migrations/0003_practice.sql")).unwrap();
    }

    pub fn add_rematch(&self) {
        self.0.borrow().execute_batch(include_str!("../../../../migrations/0004_rematch.sql")).unwrap();
    }
}
