//! The way to the database. The SQL is the same everywhere: Cloudflare D1 on the site, SQLite in memory in the tests.

use serde::Deserialize;
use std::collections::HashMap;

/// A value that goes in or comes out.
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(untagged)]
pub enum Val {
    Int(i64),
    /// D1 gives every number as a float.
    Real(f64),
    Text(String),
    Null,
}

impl From<i64> for Val {
    fn from(n: i64) -> Val {
        Val::Int(n)
    }
}
impl From<bool> for Val {
    fn from(b: bool) -> Val {
        Val::Int(b.into())
    }
}
impl From<&str> for Val {
    fn from(s: &str) -> Val {
        Val::Text(s.into())
    }
}
impl From<&String> for Val {
    fn from(s: &String) -> Val {
        Val::Text(s.clone())
    }
}
impl From<String> for Val {
    fn from(s: String) -> Val {
        Val::Text(s)
    }
}
impl<T: Into<Val>> From<Option<T>> for Val {
    fn from(v: Option<T>) -> Val {
        v.map_or(Val::Null, Into::into)
    }
}

/// One statement. Values go in as ?1, ?2 and so on, never as part of the text.
#[derive(Clone, Debug)]
pub struct Sql(pub &'static str, pub Vec<Val>);

#[macro_export]
#[doc(hidden)]
macro_rules! sql {
    ($text:expr $(, $value:expr)* $(,)?) => { $crate::db::Sql($text, vec![$($crate::db::Val::from($value)),*]) };
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(transparent)]
pub struct Row(pub HashMap<String, Val>);

impl Row {
    pub fn int(&self, name: &str) -> Option<i64> {
        match self.0.get(name) {
            Some(Val::Int(n)) => Some(*n),
            Some(Val::Real(f)) => Some(*f as i64),
            _ => None,
        }
    }

    /// For a column that is never NULL.
    pub fn num(&self, name: &str) -> i64 {
        self.int(name).unwrap_or_default()
    }

    pub fn text(&self, name: &str) -> Option<String> {
        match self.0.get(name) {
            Some(Val::Text(s)) => Some(s.clone()),
            _ => None,
        }
    }

    /// For a column that is never NULL.
    pub fn str(&self, name: &str) -> String {
        self.text(name).unwrap_or_default()
    }
}

#[allow(async_fn_in_trait)] // The Worker has one thread, so no future has to be Send.
pub trait Db {
    /// Runs all statements as one step: all of them hold, or none. Gives the rows of each one.
    async fn run(&self, batch: Vec<Sql>) -> Result<Vec<Vec<Row>>, String>;
}
