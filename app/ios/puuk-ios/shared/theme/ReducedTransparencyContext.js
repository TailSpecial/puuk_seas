import { createContext } from 'react';

// The settings hint also needs to distinguish an explicit solid preference from an accessibility override.
export default createContext(false);
