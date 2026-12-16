/**
 * Jest test setup: use an in-memory SQLite database for every test run.
 */
process.env['DB_PATH'] = ':memory:';
process.env['JWT_SECRET'] = 'test-secret-do-not-use-in-prod';
