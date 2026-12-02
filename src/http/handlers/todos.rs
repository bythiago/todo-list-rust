use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::models::Todo;

#[laravel::input(fills = Todo)]
#[validate(anyone)]
pub struct NewTodo {
    #[validate(required, max_length(255))]
    pub title: String,
}

#[laravel::input(fills = Todo)]
#[validate(anyone)]
pub struct UpdateTodo {
    pub completed: bool,
}

pub async fn index() -> laravel::Result<Page> {
    let todos = Todo::query().order_by(Todo::created_at.desc()).get().await?;

    Ok(inertia::render("Todos/Index", props! { todos }))
}

pub async fn store(Valid(input): Valid<NewTodo>) -> laravel::Result<Redirect> {
    create!(Todo { ..input }).await?;

    Ok(Redirect::to("/todos"))
}

pub async fn update(mut todo: Todo, Valid(input): Valid<UpdateTodo>) -> laravel::Result<Redirect> {
    update!(todo { ..input }).await?;

    Ok(Redirect::to("/todos"))
}

pub async fn destroy(todo: Todo) -> laravel::Result<Redirect> {
    todo.delete().await?;

    Ok(Redirect::to("/todos"))
}
