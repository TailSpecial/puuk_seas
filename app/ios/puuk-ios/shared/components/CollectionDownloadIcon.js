import React from 'react';
import Svg, { Path } from 'react-native-svg';

export default function CollectionDownloadIcon({ complete, color }) {
  return (
    <Svg
      width={23}
      height={23}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d={complete ? 'm6 12 4 4 8-8' : 'M12 5v10m-4-4 4 4 4-4M7 19h10'} />
    </Svg>
  );
}
