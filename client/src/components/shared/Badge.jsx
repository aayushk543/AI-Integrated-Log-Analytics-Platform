import React from 'react';
import { getSeverityBadgeClass } from '../../utils/formatters';

export default function Badge({ level, variant, children, className = '' }) {
  const badgeClass = level
    ? getSeverityBadgeClass(level)
    : variant
      ? `badge badge-${variant}`
      : 'badge badge-info';

  return (
    <span className={`${badgeClass} ${className}`}>
      {children || level}
    </span>
  );
}
