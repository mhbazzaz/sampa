import { AssessmentRequest } from 'src/assessment/entities/assessment-request.entity';
import { Column, Entity, Index, ManyToOne, OneToMany } from 'typeorm';
import { AbstractEntity } from 'src/database/abstract.entity';
import { Member } from 'src/member/entities/member.entity';
import { Group } from 'src/group/entities/group.entity';
import { AssetType } from './asset-type.entity';

@Entity()
@Index('asset_referenceId_baseline', ['referenceId', 'baseline'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class AssetToAudit extends AbstractEntity<AssetToAudit> {
  @Column({ type: String })
  title: string;

  @Column()
  referenceId: string;

  @Column({ nullable: true })
  baseline: string;

  @Column({ type: 'uuid', nullable: true })
  accountableId: string;

  @Column({ type: String, nullable: true })
  accountableDeputyId: string;

  @Column({ type: String, nullable: true })
  accountableDeputyName: string;

  @Column({ type: String, nullable: true })
  accountableManagementId: string;

  @Column({ type: String, nullable: true })
  accountableManagementName: string;

  @Column({ type: String, nullable: true })
  accountableGroupId: string;

  @Column({ type: String, nullable: true })
  accountableGroupName: string;

  @Column({ type: 'uuid', nullable: true })
  responsibleId: string;

  @Column({ type: String, nullable: true })
  responsibleDeputyId: string;

  @Column({ type: String, nullable: true })
  responsibleDeputyName: string;

  @Column({ type: String, nullable: true })
  responsibleManagementId: string;

  @Column({ type: String, nullable: true })
  responsibleManagementName: string;

  @Column({ type: String, nullable: true })
  responsibleGroupId: string;

  @Column({ type: String, nullable: true })
  responsibleGroupName: string;

  @ManyToOne(() => Member)
  accountable: Member;

  @ManyToOne(() => Member)
  responsible: Member;

  @Column()
  assetTypeId: string;

  @ManyToOne(() => AssetType)
  assetType?: AssetType;

  @OneToMany(() => Group, (group) => group.asset)
  group?: Group[];

  @OneToMany(
    () => AssessmentRequest,
    (assessmentRequest) => assessmentRequest.asset,
  )
  assessmentRequests: AssessmentRequest[];
}
