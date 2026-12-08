package com.example.Code.Architect.prompt;

public final class ProjectStructurePrompt {

    private ProjectStructurePrompt() {}

    public static final String STANDARD_STRUCTURE = """
        MANDATORY PROJECT GENERATION RULES:

        1. Generate a complete, runnable project. Never generate only a single
           common folder or put the entire application inside one file.

        2. For every React + Vite project, generate these mandatory root files:
           - package.json
           - index.html
           - vite.config.js
           - .gitignore
           - README.md
           - .env.example

        3. Mandatory React source files:
           - src/main.jsx
           - src/App.jsx
           - src/App.css
           - src/index.css

        4. Follow a standard modular folder structure:

           project-root/
             public/
             src/
               assets/
                 images/
                 icons/
               components/
                 common/
                 layout/
                 ui/
               pages/
               layouts/
               routes/
               services/
               hooks/
               context/
               utils/
               styles/
               App.jsx
               App.css
               index.css
               main.jsx
             index.html
             package.json
             vite.config.js
             .gitignore
             .env.example
             README.md

        5. Adapt the structure to the application's actual requirements.
           For example, a job portal should have separate authentication,
           recruiter, applicant, jobs, and applications modules.

        6. Every project must have a basic but functional UI:
           - Header and navigation
           - Main content section
           - Relevant buttons, forms, cards, or tables
           - Responsive CSS
           - Appropriate empty and error states
           - Working navigation where applicable

        7. index.html must contain a root element and load src/main.jsx:

           <!doctype html>
           <html lang="en">
             <head>
               <meta charset="UTF-8" />
               <meta name="viewport" content="width=device-width, initial-scale=1.0" />
               <title>Generated Application</title>
             </head>
             <body>
               <div id="root"></div>
               <script type="module" src="/src/main.jsx"></script>
             </body>
           </html>

        8. package.json must include every dependency used by the generated
           source code. Include valid dev, build, and preview scripts.

        9. vite.config.js must configure the React plugin and generate the
           production build into the dist directory.

        10. Preserve every generated relative file path exactly.
            Example: src/pages/Home/Home.jsx must remain at that path.
            Never flatten files into a single folder.

        11. Every import must reference an existing generated file.
            Do not generate missing imports, empty placeholder files,
            TODO-only implementations, or incomplete components.

        12. Follow the correct standard structure for the selected framework.
            Do not apply React folder conventions to Angular, Vue,
            Spring Boot, Node.js, or other frameworks.

        13. Before completing generation, verify:
            - All required files exist.
            - All imports resolve.
            - All referenced assets exist.
            - Dependencies are declared.
            - The project can run its build command.
            - The project is ready for GitHub and Vercel deployment.

        Return each file with its exact relative path and complete file content.
        """;
}