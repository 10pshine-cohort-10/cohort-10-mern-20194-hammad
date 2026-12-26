// Adds DOM matchers such as toBeInTheDocument() and toHaveTextContent() to expect.
import '@testing-library/jest-dom';

// The app loads the user's labels on every signed-in page. Most tests don't care, so the labels
// API answers "no labels" unless a test says otherwise (jest.mocked(labelsApi).list...).
// Restored before each test, because many tests reset all mocks afterwards.
import { labelsApi } from './src/api/labels.api';

jest.mock('./src/api/labels.api');

beforeEach(() => {
  const mocked = jest.mocked(labelsApi);
  mocked.list.mockResolvedValue([]);
});
