import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CategoriesModule } from '../categories/categories.module';
import { StorageModule } from '../media/storage.module';
import { FollowsModule } from '../follows/follows.module';
import { SavedSearchesModule } from '../saved-searches/saved-searches.module';
import { ListingsController, MyListingsController } from './listings.controller';
import { ListingsService } from './listings.service';

@Module({
  imports: [AuthModule, CategoriesModule, StorageModule, SavedSearchesModule, FollowsModule],
  controllers: [MyListingsController, ListingsController],
  providers: [ListingsService],
  exports: [ListingsService],
})
export class ListingsModule {}
