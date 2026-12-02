import { router, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';

interface Todo {
    id: number;
    title: string;
    completed: boolean;
}

interface Props {
    todos: Todo[];
}

export default function Index({ todos }: Props) {
    const { data, setData, post, processing, errors, reset } = useForm({
        title: '',
    });

    const remaining = todos.filter((todo) => !todo.completed).length;

    function addTodo(event: FormEvent) {
        event.preventDefault();

        post('/todos', {
            preserveScroll: true,
            onSuccess: () => reset(),
        });
    }

    function toggleTodo(todo: Todo) {
        router.patch(`/todos/${todo.id}`, { completed: !todo.completed }, { preserveScroll: true });
    }

    function deleteTodo(todo: Todo) {
        router.delete(`/todos/${todo.id}`, { preserveScroll: true });
    }

    return (
        <div className="flex min-h-screen justify-center bg-zinc-50 px-6 py-16 text-zinc-800">
            <main className="w-full max-w-xl">
                <header className="mb-8 flex items-end justify-between gap-4">
                    <div>
                        <a
                            href="/"
                            className="text-xs font-medium text-zinc-500 underline decoration-zinc-400/40 underline-offset-4 transition hover:text-zinc-800"
                        >
                            ← Home
                        </a>
                        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900">Todo list</h1>
                    </div>

                    <p className="text-sm text-zinc-500">
                        {remaining} {remaining === 1 ? 'task' : 'tasks'} left
                    </p>
                </header>

                <form onSubmit={addTodo} className="mb-6 flex items-start gap-3">
                    <div className="flex-1">
                        <input
                            type="text"
                            value={data.title}
                            onChange={(event) => setData('title', event.target.value)}
                            placeholder="What needs to be done?"
                            autoFocus
                            className="w-full rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm shadow-sm outline-none transition placeholder:text-zinc-400 focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200"
                        />
                        {errors.title && <p className="mt-1.5 text-sm text-red-600">{errors.title}</p>}
                    </div>

                    <button
                        type="submit"
                        disabled={processing}
                        className="rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Add
                    </button>
                </form>

                <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
                    {todos.length === 0 && (
                        <li className="px-5 py-10 text-center text-sm text-zinc-500">
                            Nothing here yet. Add your first task above.
                        </li>
                    )}

                    {todos.map((todo) => (
                        <li key={todo.id} className="group flex items-center gap-3 px-5 py-3.5">
                            <input
                                type="checkbox"
                                checked={todo.completed}
                                onChange={() => toggleTodo(todo)}
                                aria-label={`Mark "${todo.title}" as ${todo.completed ? 'incomplete' : 'complete'}`}
                                className="size-4 shrink-0 cursor-pointer accent-zinc-900"
                            />

                            <span
                                className={
                                    todo.completed
                                        ? 'flex-1 text-sm text-zinc-400 line-through'
                                        : 'flex-1 text-sm text-zinc-800'
                                }
                            >
                                {todo.title}
                            </span>

                            <button
                                type="button"
                                onClick={() => deleteTodo(todo)}
                                aria-label={`Delete "${todo.title}"`}
                                className="rounded-md px-2 py-1 text-xs font-medium text-zinc-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                            >
                                Delete
                            </button>
                        </li>
                    ))}
                </ul>
            </main>
        </div>
    );
}
