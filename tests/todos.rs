use laravel::model::create;
use laravel::testing::prelude::*;

use app::models::Todo;

#[laravel::test]
async fn the_todo_page_lists_todos(app: Application) -> laravel::Result<()> {
    Todo::factory().count(2).create().await?;

    app.get("/todos")
        .await
        .assert_inertia()
        .component("Todos/Index")
        .has_count("todos", 2);

    Ok(())
}

#[laravel::test]
async fn todos_can_be_created(app: Application) {
    app.post("/todos").form([("title", "Buy milk")]).await.assert_redirect();

    app.assert_database_has("todos", json!({ "title": "Buy milk", "completed": false }))
        .await;
}

#[laravel::test]
async fn todo_titles_are_required(app: Application) {
    app.post("/todos")
        .form([("title", "")])
        .await
        .assert_invalid(&["title"]);

    app.assert_database_empty("todos").await;
}

#[laravel::test]
async fn todos_can_be_completed_and_reopened(app: Application) -> laravel::Result<()> {
    let todo = create!(Todo {
        title: "Ship the feature"
    })
    .await?;

    app.patch(format!("/todos/{}", todo.id))
        .json(json!({ "completed": true }))
        .await
        .assert_redirect();

    app.assert_database_has("todos", json!({ "id": todo.id, "completed": true }))
        .await;

    app.patch(format!("/todos/{}", todo.id))
        .json(json!({ "completed": false }))
        .await
        .assert_redirect();

    app.assert_database_has("todos", json!({ "id": todo.id, "completed": false }))
        .await;

    Ok(())
}

#[laravel::test]
async fn todos_can_be_deleted(app: Application) -> laravel::Result<()> {
    let todo = create!(Todo {
        title: "Temporary task"
    })
    .await?;

    app.delete(format!("/todos/{}", todo.id)).await.assert_redirect();

    app.assert_model_missing(&todo).await;

    Ok(())
}
