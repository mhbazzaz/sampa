import { Action } from 'src/action/entities/action.entity';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { AbstractEntity } from 'src/database/abstract.entity';
import { State } from 'src/states/entities/state.entity';
import { Column, Entity, OneToMany } from 'typeorm';

@Entity()
export class Process extends AbstractEntity<Process> {
  @Column({ type: 'varchar' })
  name: ProcessEnum;

  @OneToMany(() => Action, (action) => action.process)
  actions?: Action[];

  @OneToMany(() => State, (state) => state.process)
  states?: State[];
}
