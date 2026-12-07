import { AssetToAudit } from 'src/asset/entities/asset-to-audit.entity';
import { BindingType } from 'src/common/enums/binding-type.enum';

export class CreateGroupInstanceDto {
  name: string;
  asset: AssetToAudit;
  superiorId?: string;
  bindingType: BindingType;
}
