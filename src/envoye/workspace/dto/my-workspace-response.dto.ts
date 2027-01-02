import { ApiProperty } from '@nestjs/swagger';
import WorkspaceResponseDto, {
  Workspace,
} from '@/envoye/workspace/dto/workspace-response.dto';

export interface MyWorkspace extends Workspace {
  memberCount: number;
}

export default class MyWorkspaceResponseDto
  extends WorkspaceResponseDto
  implements MyWorkspace
{
  @ApiProperty({ description: 'Number of active teammates in the workspace' })
  memberCount: number;
}
