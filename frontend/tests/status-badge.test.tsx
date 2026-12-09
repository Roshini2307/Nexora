import React from 'react';
import { render, screen } from '@testing-library/react';
import {
  ProjectHealthBadge,
  ReviewStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from '@/components/ui/status-badge';

describe('Nexora accessible status and priority badges', () => {
  it('renders text labels alongside icons so color is never the sole indicator', () => {
    render(
      <div>
        <TaskStatusBadge status="BLOCKED" />
        <TaskPriorityBadge priority="URGENT" />
        <ProjectHealthBadge health="AT_RISK" />
        <ReviewStatusBadge status="CLARIFICATION_REQUESTED" />
      </div>,
    );

    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.getByText('Urgent')).toBeInTheDocument();
    expect(screen.getByText('At Risk')).toBeInTheDocument();
    expect(screen.getByText('Clarification Requested')).toBeInTheDocument();
  });
});
