<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CatalogImportRequest;
use App\Services\CatalogImportService;
use Illuminate\Http\JsonResponse;

class CatalogImportController extends Controller
{
    public function __construct(private readonly CatalogImportService $importService)
    {
    }

    public function store(CatalogImportRequest $request): JsonResponse
    {
        $v = $request->validated();
        $result = $this->importService->import(
            $v['format'],
            $v['payload'],
            $v['default_source_name'] ?? null,
            $v['default_source_url'] ?? null
        );

        return response()->json(['ok' => true, 'data' => $result], 201);
    }
}
