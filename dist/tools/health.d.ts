export declare const healthTools: ({
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            postcode: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            name?: undefined;
            location_id?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            name: {
                type: string;
                description: string;
            };
            postcode: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            location_id?: undefined;
        };
        required?: undefined;
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            location_id: {
                type: string;
                description: string;
            };
            postcode?: undefined;
            limit?: undefined;
            name?: undefined;
        };
        required: string[];
    };
})[];
export declare function handleHealthTool(name: string, args: any): Promise<string>;
