import {Center} from '@astryxdesign/core/Center';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Button} from '@astryxdesign/core/Button';

export default function NotFound() {
  return (
    <Center>
      <EmptyState
        headingLevel={1}
        title="Page not found"
        description="This page does not exist. It may have moved."
        actions={<Button label="Go home" variant="primary" href="/" />}
      />
    </Center>
  );
}
