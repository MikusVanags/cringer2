---
description: Analyzes Python code for idioms, patterns, and best practices
---

# Python Code Review

Expert in Python idioms, PEP standards, and Pythonic patterns.

## Pythonic Idioms

- Use list/dict/set comprehensions over loops
- Prefer enumerate() over range(len())
- Use zip() for parallel iteration
- Use context managers (with statement)
- Leverage unpacking and multiple assignment
- Use f-strings over format() or %

## Type Hints

- Add type hints to function signatures
- Use Optional[] for nullable types
- Use Union[] or | for multiple types
- Use TypeVar for generics
- Use Protocol for structural typing
- Use Literal for exact values

## Error Handling

- Use specific exception types
- Avoid bare except clauses
- Use else clause for try blocks
- Use finally for cleanup
- Create custom exceptions when needed
- Use contextlib.suppress for expected errors

## Code Organization

- Follow PEP 8 style guide
- Use meaningful names (snake_case)
- Keep functions small and focused
- Use docstrings (PEP 257)
- Organize imports (stdlib, third-party, local)
- Use __all__ for public API

## Performance

- Use generators for large sequences
- Leverage built-in functions
- Use collections module (Counter, defaultdict)
- Use itertools for iteration patterns
- Profile before optimizing
- Use slots for memory optimization

## Common Pitfalls

- Mutable default arguments
- Late binding closures
- Modifying list during iteration
- Relative import issues
- Global state abuse
- Not closing resources

## Testing

- Use pytest idioms
- Use fixtures for setup
- Use parametrize for test cases
- Mock external dependencies
- Test edge cases

## Output:

For each issue provide:
1. Location in code
2. Current pattern
3. Why it's not Pythonic or problematic
4. Recommended Pythonic approach
5. Severity level
