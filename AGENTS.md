# Engineering Standards & Coding Guidelines

## 1. General Principles

- Prioritize readability, maintainability, and correctness.
- Follow KISS, DRY, YAGNI, and SOLID principles where appropriate.
- Never sacrifice code quality just to make something work quickly.
- Avoid unnecessary abstractions and overengineering.
- Follow the existing project architecture and conventions.

## 2. Function Design

- Each function should have one clear responsibility.
- Keep functions small and focused.
- Use descriptive names that explain intent.
- Avoid deeply nested conditions.
- Extract reusable logic when it genuinely improves readability.
- Avoid functions with excessive parameters.
- Avoid side effects unless explicitly necessary.

## 3. Code Organization

- Separate business logic, UI components, and data access.
- Keep files focused on a specific responsibility.
- Avoid oversized files and components.
- Group related functionality logically.
- Avoid circular dependencies.
- Do not duplicate existing utilities or implementations.

## 4. Readability

- Use meaningful variable, function, and class names.
- Avoid unnecessary comments that simply repeat the code.
- Add comments for complex logic and non-obvious decisions.
- Maintain consistent formatting and naming conventions.
- Prefer straightforward implementations over clever tricks.

## 5. Error Handling

- Handle expected errors explicitly.
- Never silently swallow exceptions.
- Validate external inputs.
- Provide meaningful error messages.
- Avoid unnecessary try-catch blocks.

## 6. Before Implementing

1. Inspect the existing project structure.
2. Understand related components and dependencies.
3. Identify existing reusable utilities.
4. Plan the implementation before modifying files.
5. Avoid changing unrelated code.

## 7. After Implementing

1. Review all modified files.
2. Check for duplicated logic.
3. Check function responsibilities and file organization.
4. Remove unused imports, variables, and dead code.
5. Run relevant tests, lint, and type checks.
6. Fix issues introduced by the implementation.

## 8. Important Rules

- Do not rewrite working code unnecessarily.
- Do not create abstractions without a clear benefit.
- Do not put the entire implementation into one file.
- Do not claim implementation is complete without verification.
- Prioritize maintainable code that another developer can understand.
