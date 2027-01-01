import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { AdminProductDto, CategoryProductsDto, LpgProductsDto, PagedList, ProductCategoryDto, ProductDto, ProductStatsDto } from '@/shared'
import { memoryStorage } from 'multer'

import { Actor, type AuditActor } from '../audit/actor'
import { AdminGuard, Can, CustomerGuard } from '../auth/guards'
import { CategoryProductsQueryDto, IdParamDto, ListProductsQueryDto, ProductBodyDto, ProductSearchQueryDto, ProductStatsQueryDto, UpdateProductDto } from '../common/dto'
import { MAX_UPLOAD_BYTES } from '../uploads/uploads.service'
import { ProductsService } from './products.service'

/**
 * Suggestions fire as the customer types, and phones on mobile data share a few carrier IPs, so this
 * route gets more than the global limit (it is one small query).
 */
const SEARCHES_PER_MINUTE = 600

const FILE_BODY = { schema: { type: 'object' as const, required: ['file'], properties: { file: { type: 'string' as const, format: 'binary' } } } }

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @UseGuards(CustomerGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('pa_at')
  @Throttle({ default: { limit: SEARCHES_PER_MINUTE, ttl: 60_000 } })
  @ApiOperation({ summary: 'What the bazar or medicine item box suggests: up to 8 active products matching q, best first (wholesale=true: only those also sold wholesale)' })
  search(@Query() query: ProductSearchQueryDto): Promise<ProductDto[]> {
    return this.products.search(query)
  }

  @Get('categories/:id')
  @UseGuards(CustomerGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('pa_at')
  @ApiOperation({ summary: "A Home category's page: the tile and its active bazar products, in staff's order, or with wholesale=true those also sold wholesale (404 when the tile is off)" })
  category(@Param() { id }: IdParamDto, @Query() query: CategoryProductsQueryDto): Promise<CategoryProductsDto> {
    return this.products.category(id, query.wholesale === 'true')
  }

  @Get('lpg')
  @UseGuards(CustomerGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('pa_at')
  @ApiOperation({ summary: "What the LPG form sells: gas refills by brand and size, and accessories, with their exact prices, in staff's order" })
  lpg(): Promise<LpgProductsDto> {
    return this.products.lpg()
  }

  /** Public, like the home page's pictures; the URL in imageUrl changes whenever the picture does. */
  @Get(':id/image')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: "A product's uploaded picture (no sign-in; the URL in imageUrl changes whenever the picture does)" })
  image(@Param() { id }: IdParamDto): Promise<StreamableFile> {
    return this.products.openImage(id)
  }
}

/** Products belong to the Catalog: its view and edit permissions open them, so no role needs a new one. */
@ApiTags('Admin: products')
@ApiCookieAuth('pa_admin_at')
@UseGuards(AdminGuard)
@Can('catalog.view')
@Controller('admin/products')
export class AdminProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'Numbered pages of products, by service, category, name, on/off and wholesale' })
  list(@Query() query: ListProductsQueryDto): Promise<PagedList<AdminProductDto>> {
    return this.products.list(query)
  }

  @Get('stats')
  @ApiOperation({ summary: 'How many products the search matches in each service' })
  stats(@Query() query: ProductStatsQueryDto): Promise<ProductStatsDto> {
    return this.products.stats(query)
  }

  @Get('categories')
  @ApiOperation({ summary: 'The Home category tiles with their bazar product counts (the form and the filter; /admin/home needs home.view)' })
  categories(): Promise<ProductCategoryDto[]> {
    return this.products.categories()
  }

  @Post()
  @Can('catalog.edit')
  @ApiOperation({ summary: 'Add a product (upload its picture next with PUT :id/image)' })
  create(@Actor() actor: AuditActor, @Body() body: ProductBodyDto): Promise<AdminProductDto> {
    return this.products.create(body, actor)
  }

  @Patch(':id')
  @Can('catalog.edit')
  update(@Actor() actor: AuditActor, @Param() { id }: IdParamDto, @Body() body: UpdateProductDto): Promise<AdminProductDto> {
    return this.products.update(id, body, actor)
  }

  @Delete(':id')
  @Can('catalog.edit')
  @HttpCode(204)
  async remove(@Actor() actor: AuditActor, @Param() { id }: IdParamDto) {
    await this.products.remove(id, actor)
  }

  @Put(':id/image')
  @Can('catalog.edit')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody(FILE_BODY)
  @ApiOperation({ summary: 'Add or replace the picture: JPG, PNG or WebP, up to 5 MB' })
  setImage(@Actor() actor: AuditActor, @Param() { id }: IdParamDto, @UploadedFile() file: Express.Multer.File | undefined): Promise<AdminProductDto> {
    return this.products.setImage(id, file, actor)
  }

  @Delete(':id/image')
  @Can('catalog.edit')
  removeImage(@Actor() actor: AuditActor, @Param() { id }: IdParamDto): Promise<AdminProductDto> {
    return this.products.removeImage(id, actor)
  }
}
