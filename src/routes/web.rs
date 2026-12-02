use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::{todos, welcome};

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);

    route.get("/todos", todos::index);
    route.post("/todos", todos::store);
    route.patch("/todos/{todo}", todos::update);
    route.delete("/todos/{todo}", todos::destroy);

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
