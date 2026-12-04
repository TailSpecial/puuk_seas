import React from 'react';
import Svg, { Path } from 'react-native-svg';

export default function ShuffleIcon({ size, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2 6h4.5c5 0 6 12 11 12H22m-3-3 3 3-3 3M2 18h4.5c1.4 0 2.5-.9 3.5-2.3m4-7.4C15 6.9 16.1 6 17.5 6H22m-3-3 3 3-3 3"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
