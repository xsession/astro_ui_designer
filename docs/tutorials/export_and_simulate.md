# Export and simulate

1. Open a design project and choose a page.
2. Use **Simulate** to exercise supported declarative interactions, page navigation and state without treating the canvas as a running production application.
3. Inspect the Simulation workbench and correct any unexpected behavior.
4. Use **Check → Validate Project** and resolve relevant problems.
5. Choose **Export** and download the generated project. Inspect the files and run them with the target framework's own tools.
   For a Next.js App Router project with Tailwind CSS, choose **File → Export → Export Next.js + Tailwind ZIP** instead. To render your own React components in that export, set them up in **Code Component Mapping…** ([details](../features/nextjs_tailwind_export.md)).

Simulation models the designer's supported interaction semantics; it does not execute every callback from an imported framework. Export creates a new generated project. For changes to an imported source-backed project, use reviewed source editing when the adapter supports it instead.
